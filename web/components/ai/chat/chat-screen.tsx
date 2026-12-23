'use client';

// Tela do chat (PRD, seção 12.3, jornada J9): conversas à esquerda e a conversa aberta à direita.
// Fica no layout de /chat, então continua montada ao ir de /chat para /chat/[id]: a primeira
// mensagem de uma conversa nova cria a sessão, troca a URL e segue transmitindo sem perder o
// turno. Sair do chat aborta a resposta em andamento (o servidor a grava como interrompida).
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Eyebrow } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { useChatSession, useChatTurn, useCreateChatSession } from '@/hooks/use-chat';
import { errorMessage } from '@/lib/api-error';
import { ChatComposer } from './chat-composer';
import { ChatWelcome, ChatWindow } from './chat-window';
import { SessionList } from './session-list';

function SessionTitle({ sessionId }: { sessionId: string | null }) {
  const session = useChatSession(sessionId);
  const title = sessionId ? session.data?.pages[0]?.session.title : 'Nova conversa';
  return (
    <h1 className="truncate font-display text-xl font-light tracking-tight text-forest-950 md:text-2xl">
      {title ?? '\u00a0'}
    </h1>
  );
}

export function ChatScreen() {
  const params = useParams<{ sessionId?: string }>();
  const sessionId = typeof params.sessionId === 'string' ? params.sessionId : null;
  const router = useRouter();
  const create = useCreateChatSession();
  const { turn, send, stop, dismiss, busy } = useChatTurn();
  const [draft, setDraft] = useState('');
  const [listOpen, setListOpen] = useState(false);

  const visibleTurn = turn && turn.sessionId === sessionId ? turn : null;
  const streaming = !!visibleTurn && visibleTurn.phase !== 'failed';

  const submit = async (text: string) => {
    const content = text.trim();
    if (!content || busy || create.isPending) return;
    let targetId = sessionId;
    if (!targetId) {
      try {
        targetId = (await create.mutateAsync()).id;
      } catch (error) {
        toast.error(errorMessage(error));
        return;
      }
      // O layout continua montado: a URL muda e o turno segue.
      router.replace(`/chat/${targetId}`, { scroll: false });
    }
    setDraft('');
    const result = await send(targetId, content);
    if (!result.ok && result.error) {
      // Erro antes do stream (409, 429...): devolve o texto para não perder a pergunta.
      setDraft((current) => current || content);
      toast.error(result.error);
    }
  };

  const startNew = () => {
    if (turn?.phase === 'failed') dismiss();
    setListOpen(false);
    router.push('/chat');
  };

  const list = (onNavigate?: () => void) => (
    <SessionList
      activeId={sessionId}
      onNew={startNew}
      onNavigate={() => {
        if (turn?.phase === 'failed') dismiss();
        onNavigate?.();
      }}
      onDeletedActive={() => router.replace('/chat')}
      busyId={busy ? (turn?.sessionId ?? null) : null}
      className="h-full"
    />
  );

  return (
    <div className="-mb-12 grid h-[calc(100dvh-7.5rem)] min-h-[32rem] gap-4 lg:h-[calc(100dvh-8rem)] lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)]">
      <aside
        aria-label="Conversas"
        className="hidden min-h-0 overflow-hidden rounded-panel border border-forest-900/5 bg-white shadow-card lg:block"
      >
        {list()}
      </aside>

      <section className="flex min-h-0 flex-col overflow-hidden rounded-panel border border-forest-900/5 bg-white/70 shadow-card backdrop-blur-md">
        <header className="flex items-center gap-3 border-b border-forest-900/5 bg-white px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Eyebrow>Chat IA</Eyebrow>
            <SessionTitle sessionId={sessionId} />
          </div>
          <Button
            variant="ghost"
            size="sm"
            icon="lucide:messages-square"
            className="lg:hidden"
            onClick={() => setListOpen(true)}
          >
            Conversas
          </Button>
          {sessionId && (
            <Button
              variant="ghost"
              size="icon"
              icon="lucide:message-square-plus"
              aria-label="Nova conversa"
              onClick={startNew}
              className="lg:hidden"
            />
          )}
        </header>

        {sessionId ? (
          <ChatWindow sessionId={sessionId} turn={visibleTurn} />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ChatWelcome onPick={(text) => void submit(text)} disabled={busy || create.isPending} />
          </div>
        )}

        <div className="border-t border-forest-900/5 bg-white/80 px-3 pt-3 pb-3 sm:px-6 sm:pb-4">
          <div className="mx-auto max-w-3xl">
            <ChatComposer
              value={draft}
              onChange={setDraft}
              onSend={() => void submit(draft)}
              onStop={stop}
              streaming={streaming}
              disabled={busy || create.isPending}
              autoFocus
            />
          </div>
        </div>
      </section>

      <Drawer open={listOpen} onClose={() => setListOpen(false)} title="Conversas" side="left">
        <div className="-mx-6 -my-6 h-[calc(100%+3rem)]">{list(() => setListOpen(false))}</div>
      </Drawer>
    </div>
  );
}
