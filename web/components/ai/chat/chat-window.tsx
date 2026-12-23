'use client';

// Conversa aberta: mensagens salvas (com "Carregar anteriores"), o turno em streaming e a rolagem
// automática. A rolagem só acompanha a resposta se o usuário estiver perto do fim; se ele subir
// para reler, aparece o botão "Ir para o fim".
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { flattenMessages, useChatSession, type ChatTurn } from '@/hooks/use-chat';
import { errorMessage } from '@/lib/api-error';
import { AssistantMessage, StreamingAnswer, UserBubble } from './chat-message';

const STICK_THRESHOLD_PX = 96;

const SUGGESTIONS = [
  'Quais apólices vencem este mês?',
  'Quais parcelas estão vencidas?',
  'Como está a produção dos últimos 30 dias?',
  'Quais sinistros estão em aberto?',
];

export function ChatWelcome({
  onPick,
  disabled,
}: {
  onPick: (text: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-10 text-center">
      <span className="relative flex size-16 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-50 text-emerald-700">
        <span aria-hidden className="absolute inset-0 rounded-2xl bg-emerald-200/40 blur-xl" />
        <Icon name="solar:magic-stick-3-linear" size={30} className="relative" />
      </span>
      <h2 className="mt-6 font-display text-3xl font-light tracking-tight text-forest-950">
        Como posso <span className="text-forest-600">ajudar?</span>
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-forest-700">
        Pergunte sobre a carteira da corretora: o assistente consulta clientes, apólices, propostas,
        sinistros, renovações, parcelas e negociações, sempre dentro do que o seu papel pode ver.
      </p>
      <ul className="mt-8 grid w-full gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((text) => (
          <li key={text}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(text)}
              className="group flex h-full w-full items-start gap-2.5 rounded-tile border border-forest-900/5 bg-white p-4 text-left text-sm text-forest-800 shadow-card transition-all hover:-translate-y-0.5 hover:border-emerald-500/30 hover:text-forest-950 disabled:pointer-events-none disabled:opacity-50"
            >
              <Icon
                name="lucide:sparkles"
                size={16}
                className="mt-0.5 shrink-0 text-emerald-600 transition-transform group-hover:scale-110"
              />
              {text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MessagesSkeleton() {
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6" aria-hidden>
      <div className="flex justify-end">
        <Skeleton className="h-11 w-2/3 max-w-sm rounded-2xl" />
      </div>
      <div className="flex gap-3">
        <Skeleton className="size-9 shrink-0" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-3.5 w-11/12" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-3/5" />
        </div>
      </div>
    </div>
  );
}

export interface ChatWindowProps {
  sessionId: string;
  /** Turno em andamento desta conversa (ou null). */
  turn: ChatTurn | null;
}

export function ChatWindow({ sessionId, turn }: ChatWindowProps) {
  const session = useChatSession(sessionId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const restoreRef = useRef<{ height: number; top: number } | null>(null);
  const [showJump, setShowJump] = useState(false);

  // Mensagens do servidor sem as que o turno local ainda está exibindo.
  const messages = flattenMessages(session.data).filter(
    (message) => !turn || message.id !== turn.userMessageId,
  );

  const scrollToEnd = (behavior: ScrollBehavior = 'auto') => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior });
  };

  // Nova conversa aberta: começa no fim (o estado do botão é reiniciado durante a renderização).
  const [shownSession, setShownSession] = useState(sessionId);
  if (shownSession !== sessionId) {
    setShownSession(sessionId);
    setShowJump(false);
  }
  useLayoutEffect(() => {
    stickRef.current = true;
  }, [sessionId]);

  // Conteúdo mudou: mantém a posição ao carregar anteriores; senão acompanha o fim.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (restoreRef.current) {
      const { height, top } = restoreRef.current;
      el.scrollTop = el.scrollHeight - height + top;
      restoreRef.current = null;
      return;
    }
    if (stickRef.current) el.scrollTop = el.scrollHeight;
  });

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickRef.current = distance < STICK_THRESHOLD_PX;
    setShowJump(distance > STICK_THRESHOLD_PX * 3);
  };

  // Ao enviar, volta para o fim mesmo que o usuário tenha subido.
  const turnKey = turn ? `${turn.sessionId}:${turn.content}` : null;
  useEffect(() => {
    if (!turnKey) return;
    stickRef.current = true;
    scrollToEnd();
  }, [turnKey]);

  const loadOlder = () => {
    const el = scrollRef.current;
    if (el) restoreRef.current = { height: el.scrollHeight, top: el.scrollTop };
    void session.fetchNextPage();
  };

  const empty = !session.isPending && messages.length === 0 && !turn;

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="h-full overflow-y-auto overscroll-contain"
        aria-label="Mensagens da conversa"
        aria-busy={session.isPending || undefined}
      >
        {session.isPending ? (
          <MessagesSkeleton />
        ) : session.isError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center text-sm text-forest-700">
            <Icon name="lucide:circle-alert" size={24} className="text-danger-600" />
            {errorMessage(session.error)}
            <Button variant="ghost" size="sm" onClick={() => session.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : empty ? (
          <p className="px-6 py-16 text-center text-sm text-forest-600">
            Nenhuma mensagem ainda. Escreva abaixo para começar.
          </p>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-6 px-3 py-6 sm:px-6">
            {session.hasNextPage && (
              <div className="flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  icon="lucide:history"
                  loading={session.isFetchingNextPage}
                  onClick={loadOlder}
                >
                  Carregar anteriores
                </Button>
              </div>
            )}
            {messages.map((message) =>
              message.role === 'USER' ? (
                <UserBubble key={message.id} content={message.content} time={message.createdAt} />
              ) : (
                <AssistantMessage key={message.id} message={message} />
              ),
            )}
            {turn && (
              <>
                <UserBubble content={turn.content} />
                <StreamingAnswer turn={turn} />
              </>
            )}
          </div>
        )}
      </div>
      {showJump && (
        <button
          type="button"
          onClick={() => {
            stickRef.current = true;
            scrollToEnd('smooth');
          }}
          className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-forest-900/10 bg-white px-3.5 py-2 text-xs font-medium text-forest-800 shadow-lg shadow-forest-900/10 transition-colors hover:text-forest-950"
        >
          <Icon name="lucide:arrow-down" size={14} />
          Ir para o fim
        </button>
      )}
    </div>
  );
}
