'use client';

// Chat com IA (PRD, seções 9.17 e 11.3): sessões, mensagens paginadas para trás e o turno em
// streaming. O turno usa POST + SSE lido por fetch (lib/sse.ts): `message` → `tool`/`token` →
// `done` ou `error`. Enquanto o turno corre, a pergunta e a resposta parcial ficam no estado local;
// no fim a conversa é relida do servidor (a fonte da verdade) e o estado local some.
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChatMessageResponse,
  ChatSessionDetailResponse,
  ChatSessionResponse,
  ChatStreamEventData,
} from '@brokia/shared';
import { api, type Paginated } from '@/lib/api-client';
import { ApiError, errorMessage } from '@/lib/api-error';
import { RESOURCES } from '@/lib/query-client';
import { readSse } from '@/lib/sse';

const SESSIONS_PAGE_SIZE = 30;
const MESSAGES_PAGE_SIZE = 50;

export const chatKeys = {
  all: [RESOURCES.chatSessions] as const,
  list: [RESOURCES.chatSessions, 'list'] as const,
  detail: (id: string) => [RESOURCES.chatSessions, 'detail', id] as const,
};

// ---------- Sessões ----------

export function useChatSessions() {
  return useInfiniteQuery({
    queryKey: chatKeys.list,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      api<Paginated<ChatSessionResponse>>('/chat/sessions', {
        query: { page: pageParam, pageSize: SESSIONS_PAGE_SIZE },
        signal,
      }),
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
  });
}

type DetailData = InfiniteData<ChatSessionDetailResponse, string | undefined>;

/** Conversa: a primeira página traz as mensagens mais recentes; as seguintes, as anteriores. */
export function useChatSession(id: string | null) {
  return useInfiniteQuery({
    queryKey: chatKeys.detail(id ?? ''),
    enabled: !!id,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api<ChatSessionDetailResponse>(`/chat/sessions/${id}`, {
        query: { before: pageParam, limit: MESSAGES_PAGE_SIZE },
        signal,
      }),
    getNextPageParam: (last) => (last.hasMore ? last.messages[0]?.id : undefined),
  });
}

/** Mensagens em ordem cronológica (páginas mais antigas primeiro). */
export function flattenMessages(data: DetailData | undefined): ChatMessageResponse[] {
  if (!data) return [];
  return [...data.pages].reverse().flatMap((page) => page.messages);
}

export function useCreateChatSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<ChatSessionResponse>('/chat/sessions', { method: 'POST', body: {} }),
    onSuccess: (session) => {
      // Conversa nova começa vazia: grava no cache para a tela não buscar o que já se sabe.
      queryClient.setQueryData<DetailData>(chatKeys.detail(session.id), {
        pages: [{ session, messages: [], hasMore: false }],
        pageParams: [undefined],
      });
      void queryClient.invalidateQueries({ queryKey: chatKeys.list });
    },
  });
}

export function useRenameChatSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; title: string }) =>
      api<ChatSessionResponse>(`/chat/sessions/${vars.id}`, {
        method: 'PATCH',
        body: { title: vars.title },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chatKeys.all }),
  });
}

export function useDeleteChatSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/chat/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: chatKeys.detail(id) });
      return queryClient.invalidateQueries({ queryKey: chatKeys.list });
    },
  });
}

// ---------- Turno em streaming ----------

export type TurnPhase = 'sending' | 'streaming' | 'stopping' | 'failed';

export interface ChatTurn {
  sessionId: string;
  content: string;
  phase: TurnPhase;
  userMessageId: string | null;
  text: string;
  /** Consulta em andamento (some quando o texto volta a chegar). */
  tool: string | null;
  /** Rótulos das consultas feitas no turno, na ordem. */
  tools: string[];
  error: string | null;
}

export interface SendResult {
  ok: boolean;
  /** Mensagem do erro HTTP antes do stream (409, 429, 404...), para a tela exibir. */
  error?: string;
}

function parse<E extends keyof ChatStreamEventData>(data: string): ChatStreamEventData[E] | null {
  try {
    return JSON.parse(data) as ChatStreamEventData[E];
  } catch {
    return null;
  }
}

/**
 * Um turno por vez. `send` resolve quando o turno termina; `stop` aborta (o servidor grava a
 * resposta parcial como interrompida). Desmontar a tela também aborta.
 */
export function useChatTurn() {
  const queryClient = useQueryClient();
  const [turn, setTurn] = useState<ChatTurn | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const update = useCallback(
    (patch: Partial<ChatTurn> | ((current: ChatTurn) => Partial<ChatTurn>)) =>
      setTurn((current) =>
        current
          ? { ...current, ...(typeof patch === 'function' ? patch(current) : patch) }
          : current,
      ),
    [],
  );

  /** Relê a conversa do servidor e só então tira o turno local (sem piscar). */
  const settle = useCallback(
    async (sessionId: string, keepOnScreen: boolean) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: chatKeys.detail(sessionId) }),
        queryClient.invalidateQueries({ queryKey: chatKeys.list }),
      ]);
      if (!keepOnScreen) setTurn(null);
    },
    [queryClient],
  );

  const send = useCallback(
    async (sessionId: string, content: string): Promise<SendResult> => {
      if (controllerRef.current) return { ok: false };
      const controller = new AbortController();
      controllerRef.current = controller;
      setTurn({
        sessionId,
        content,
        phase: 'sending',
        userMessageId: null,
        text: '',
        tool: null,
        tools: [],
        error: null,
      });

      let finished: 'done' | 'error' | null = null;
      let savedAnswer = false;
      try {
        await readSse(`/api/v1/chat/sessions/${sessionId}/messages`, {
          method: 'POST',
          body: { content },
          signal: controller.signal,
          onOpen: () => update({ phase: 'streaming' }),
          onMessage: ({ event, data }) => {
            if (event === 'message') {
              const payload = parse<'message'>(data);
              if (payload) update({ userMessageId: payload.userMessageId });
              // Título automático e ordem da lista mudam com a primeira mensagem.
              void queryClient.invalidateQueries({ queryKey: chatKeys.list });
            } else if (event === 'tool') {
              const payload = parse<'tool'>(data);
              if (payload) {
                update((current) => ({
                  tool: payload.label,
                  tools: [...current.tools, payload.label],
                }));
              }
            } else if (event === 'token') {
              const payload = parse<'token'>(data);
              if (payload) update((current) => ({ text: current.text + payload.text, tool: null }));
            } else if (event === 'done') {
              finished = 'done';
              savedAnswer = true;
            } else if (event === 'error') {
              const payload = parse<'error'>(data);
              finished = 'error';
              savedAnswer = !!payload?.assistantMessageId;
              update({
                phase: 'failed',
                tool: null,
                error: payload?.message ?? 'Não foi possível gerar a resposta agora.',
              });
            }
          },
        });
        // Falha com a resposta gravada: a mensagem FAILED vem do servidor com o motivo.
        // Sem gravação (ou stream cortado sem `done`), o turno fica na tela com o erro.
        if (!finished) {
          update({
            phase: 'failed',
            tool: null,
            error: 'A conexão caiu antes do fim da resposta.',
          });
        }
        await settle(sessionId, !savedAnswer);
        return { ok: true };
      } catch (error) {
        if (controller.signal.aborted) {
          // Parado pelo usuário: o servidor grava a parte gerada como interrompida.
          update({ phase: 'stopping', tool: null });
          await new Promise((resolve) => setTimeout(resolve, 700));
          await settle(sessionId, false);
          return { ok: true };
        }
        setTurn(null);
        if (error instanceof ApiError) void settle(sessionId, false);
        return { ok: false, error: errorMessage(error) };
      } finally {
        controllerRef.current = null;
      }
    },
    [queryClient, settle, update],
  );

  const stop = useCallback(() => controllerRef.current?.abort(), []);
  const dismiss = useCallback(() => setTurn(null), []);

  return { turn, send, stop, dismiss, busy: turn !== null && turn.phase !== 'failed' };
}
