// Chat com IA (PRD, seções 8.18, 9.17 e 11.3). Sessões só do próprio usuário (de outro → 404).
// Um turno por vez em cada sessão (trava no Redis). A mensagem do usuário é gravada antes de
// chamar o modelo; a resposta, ao final, como COMPLETE, INTERRUPTED (cliente desconectou) ou
// FAILED (erro ou tempo esgotado). A memória do turno são as últimas 20 mensagens COMPLETE.
import { randomUUID } from 'node:crypto';
import {
  CHAT_TITLE_MAX_LENGTH,
  ROLE_LABELS,
  type ChatMessageResponse,
  type ChatSessionCreateBody,
  type ChatSessionDetailQuery,
  type ChatSessionDetailResponse,
  type ChatSessionResponse,
  type ChatSessionUpdateBody,
  type ChatStreamEvent,
  type ChatStreamEventData,
  type TenantRole,
} from '@brokia/shared';
import { AIMessage, HumanMessage, SystemMessage, type BaseMessage } from '@langchain/core/messages';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { formatDateBr, todayInSaoPaulo } from '../../shared/date/date.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { getTenantPrisma } from '../../shared/db/tenant-prisma.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
} from '../../shared/http/pagination.js';
import { getRedis } from '../../shared/redis/redis.js';
import { buildChatGraph, CHAT_RECURSION_LIMIT, CHAT_TIMEOUT_MS } from '../ai/graphs/chat.graph.js';
import { AiNotConfiguredError } from '../ai/model.js';
import { buildChatPrompt } from '../ai/prompts/chat.prompt.js';
import type { ToolCallRecord } from '../ai/tools/registry.js';
import * as repo from './chat.repository.js';

const NOT_FOUND = 'Chat session not found.';
export const TURN_IN_PROGRESS = 'Wait for the previous answer to finish.';
export const DEFAULT_TITLE = 'Nova conversa';
const HISTORY_SIZE = 20;
const LOCK_TTL_MS = 120_000;

const FAILURE_MESSAGES = {
  generic: 'Não foi possível gerar a resposta agora. Tente novamente em instantes.',
  timeout: 'A resposta demorou demais e foi interrompida. Tente uma pergunta mais específica.',
  notConfigured: 'O assistente de IA não está configurado neste ambiente.',
} as const;

// ---------- Respostas ----------

function toSession(row: repo.SessionRow): ChatSessionResponse {
  return {
    id: row.id,
    title: row.title,
    lastMessageAt: row.lastMessageAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

function toMessage(row: repo.MessageRow): ChatMessageResponse {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    status: row.status,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
  };
}

function requireUser(ctx: RequestContext): string {
  assertCan(ctx, 'ai', 'chat');
  if (!ctx.userId) throw new ForbiddenError();
  return ctx.userId;
}

async function requireSession(ctx: RequestContext, id: string, userId: string) {
  const row = await repo.findSession(getTenantPrisma(ctx), id, userId);
  if (!row) throw new NotFoundError(NOT_FOUND);
  return row;
}

/** Título automático: começo da primeira mensagem, numa linha só. */
export function titleFromMessage(content: string): string {
  const line = content.replace(/\s+/g, ' ').trim();
  if (line.length <= CHAT_TITLE_MAX_LENGTH) return line;
  return `${line.slice(0, CHAT_TITLE_MAX_LENGTH - 1).trimEnd()}…`;
}

// ---------- Sessões ----------

/**
 * Auditoria de sessões de chat só com o id: o título pode ser o começo de uma mensagem, e
 * mensagens de chat nunca vão para a auditoria (PRD, seção 8.20).
 */
function sessionAudit(action: string, id: string) {
  return { action, entityType: 'chat_session', entityId: id };
}

export async function listSessions(
  ctx: RequestContext,
  query: PaginationQuery,
): Promise<Page<ChatSessionResponse>> {
  const userId = requireUser(ctx);
  const [rows, total] = await repo.listSessions(getTenantPrisma(ctx), userId, toSkipTake(query));
  return buildPage(rows.map(toSession), total, query);
}

export async function createSession(
  ctx: RequestContext,
  body: ChatSessionCreateBody,
): Promise<ChatSessionResponse> {
  const userId = requireUser(ctx);
  const row = await getTenantPrisma(ctx).$transaction(async (tx) => {
    const created = await repo.createSession(tx, { userId, title: body.title ?? DEFAULT_TITLE });
    await audit.record(tx, ctx, sessionAudit('chat_session.create', created.id));
    return created;
  });
  return toSession(row);
}

export async function getSession(
  ctx: RequestContext,
  id: string,
  query: ChatSessionDetailQuery,
): Promise<ChatSessionDetailResponse> {
  const userId = requireUser(ctx);
  const db = getTenantPrisma(ctx);
  const session = await requireSession(ctx, id, userId);
  let cursor: { id: string; createdAt: Date } | null = null;
  if (query.before) {
    cursor = await repo.findMessage(db, id, query.before);
    if (!cursor) throw new NotFoundError('Message not found.');
  }
  const rows = await repo.listMessagesBefore(db, id, cursor, query.limit + 1);
  const hasMore = rows.length > query.limit;
  return {
    session: toSession(session),
    messages: rows.slice(0, query.limit).reverse().map(toMessage),
    hasMore,
  };
}

export async function updateSession(
  ctx: RequestContext,
  id: string,
  body: ChatSessionUpdateBody,
): Promise<ChatSessionResponse> {
  const userId = requireUser(ctx);
  await requireSession(ctx, id, userId);
  const row = await getTenantPrisma(ctx).$transaction(async (tx) => {
    const updated = await repo.updateSession(tx, id, { title: body.title });
    await audit.record(tx, ctx, sessionAudit('chat_session.rename', id));
    return updated;
  });
  return toSession(row);
}

export async function deleteSession(ctx: RequestContext, id: string): Promise<void> {
  const userId = requireUser(ctx);
  await requireSession(ctx, id, userId);
  // As mensagens saem em cascata (FK onDelete: Cascade).
  await getTenantPrisma(ctx).$transaction(async (tx) => {
    await repo.deleteSession(tx, id);
    await audit.record(tx, ctx, sessionAudit('chat_session.delete', id));
  });
}

// ---------- Trava por sessão ----------

const lockKey = (sessionId: string) => `chat:lock:${sessionId}`;

/** Libera só se a trava ainda é deste turno (o TTL pode ter expirado e outro turno começado). */
const RELEASE_SCRIPT = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end`;

async function acquireLock(sessionId: string): Promise<string | null> {
  const token = randomUUID();
  const ok = await getRedis().set(lockKey(sessionId), token, 'PX', LOCK_TTL_MS, 'NX');
  return ok === 'OK' ? token : null;
}

async function releaseLock(sessionId: string, token: string): Promise<void> {
  await getRedis().eval(RELEASE_SCRIPT, 1, lockKey(sessionId), token);
}

// ---------- Turno ----------

export interface ChatTurn {
  sessionId: string;
  userMessageId: string;
  content: string;
  /** Libera a trava da sessão (idempotente). */
  release: () => Promise<void>;
}

/**
 * Começa um turno: valida a sessão (404), pega a trava (409) e grava a mensagem do usuário.
 * Tudo antes de abrir o SSE, para que esses erros ainda saiam como JSON.
 */
export async function startTurn(
  ctx: RequestContext,
  sessionId: string,
  content: string,
): Promise<ChatTurn> {
  const userId = requireUser(ctx);
  const session = await requireSession(ctx, sessionId, userId);
  const token = await acquireLock(sessionId);
  if (!token) throw new ConflictError(TURN_IN_PROGRESS);

  let released = false;
  const release = async () => {
    if (released) return;
    released = true;
    await releaseLock(sessionId, token);
  };

  try {
    const db = getTenantPrisma(ctx);
    const first = (await repo.countMessages(db, sessionId)) === 0;
    const message = await db.$transaction(async (tx) => {
      const created = await repo.createMessage(tx, {
        sessionId,
        role: 'USER',
        content,
        status: 'COMPLETE',
      });
      await repo.updateSession(tx, sessionId, {
        lastMessageAt: created.createdAt,
        ...(first && session.title === DEFAULT_TITLE ? { title: titleFromMessage(content) } : {}),
      });
      return created;
    });
    return { sessionId, userMessageId: message.id, content, release };
  } catch (error) {
    await release();
    throw error;
  }
}

/**
 * Histórico para o modelo: mensagens COMPLETE mais recentes, em ordem, começando por uma do
 * usuário e sem dois turnos seguidos do mesmo autor (o Gemini exige alternância).
 */
export function toHistory(rows: { role: 'USER' | 'ASSISTANT'; content: string }[]): BaseMessage[] {
  const ordered = [...rows].reverse();
  while (ordered[0]?.role === 'ASSISTANT') ordered.shift();
  const merged: { role: 'USER' | 'ASSISTANT'; content: string }[] = [];
  for (const row of ordered) {
    const last = merged.at(-1);
    if (last && last.role === row.role) last.content = `${last.content}\n\n${row.content}`;
    else merged.push({ ...row });
  }
  return merged.map((row) =>
    row.role === 'USER' ? new HumanMessage(row.content) : new AIMessage(row.content),
  );
}

async function buildMessages(ctx: RequestContext, turn: ChatTurn): Promise<BaseMessage[]> {
  const db = getTenantPrisma(ctx);
  const [history, brokerage, user] = await Promise.all([
    repo.recentCompleteMessages(db, turn.sessionId, HISTORY_SIZE, turn.userMessageId),
    // PLATFORM-SCOPE: nome da corretora do próprio contexto (brokerages não é modelo de tenant).
    basePrisma.brokerage.findUnique({ where: { id: ctx.brokerageId }, select: { name: true } }),
    // PLATFORM-SCOPE: nome do próprio usuário (users não é modelo de tenant).
    basePrisma.user.findUnique({ where: { id: ctx.userId ?? '' }, select: { name: true } }),
  ]);
  const system = buildChatPrompt({
    brokerageName: brokerage?.name ?? '',
    userName: user?.name ?? '',
    roleLabel: ctx.role === 'system' ? 'sistema' : ROLE_LABELS[ctx.role as TenantRole],
    todayBr: formatDateBr(todayInSaoPaulo()),
  });
  // A última do histórico pode ser do usuário (resposta anterior falhou): toHistory junta as duas.
  const conversation = toHistory([
    { role: 'USER', content: turn.content },
    ...history.map((row) => ({ role: row.role, content: row.content })),
  ]);
  return [new SystemMessage(system), ...conversation];
}

/** O logger da requisição (só métricas: nunca o prompt nem a resposta). */
export interface TurnLogger {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
}

export type ChatEmitter = <E extends ChatStreamEvent>(
  event: E,
  data: ChatStreamEventData[E],
) => void;

export interface TurnResult {
  status: 'COMPLETE' | 'INTERRUPTED' | 'FAILED';
  assistantMessageId: string | null;
}

/** Texto de um chunk do modelo (string ou partes). */
function chunkText(chunk: unknown): string {
  if (!chunk || typeof chunk !== 'object' || !('content' in chunk)) return '';
  const content = (chunk as { content: unknown }).content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === 'object' && 'type' in part && part.type === 'text' && 'text' in part
          ? String(part.text)
          : '',
      )
      .join('');
  }
  return '';
}

function failureMessage(error: unknown, timedOut: boolean): string {
  if (error instanceof AiNotConfiguredError) return FAILURE_MESSAGES.notConfigured;
  if (timedOut) return FAILURE_MESSAGES.timeout;
  return FAILURE_MESSAGES.generic;
}

/**
 * Executa o turno: transmite tokens e chamadas de tool por `emit`, grava a resposta e libera a
 * trava. `clientSignal` aborta quando o cliente desconecta. Logs só com métricas.
 */
export async function runTurn(
  ctx: RequestContext,
  turn: ChatTurn,
  emit: ChatEmitter,
  clientSignal: AbortSignal,
  log: TurnLogger,
): Promise<TurnResult> {
  const startedAt = Date.now();
  const timeout = AbortSignal.timeout(CHAT_TIMEOUT_MS);
  const signal = AbortSignal.any([clientSignal, timeout]);
  const toolCalls: ToolCallRecord[] = [];
  let text = '';
  let usage = { inputTokens: 0, outputTokens: 0, toolCalls: 0 };
  let status: TurnResult['status'] = 'COMPLETE';
  let errorMessage: string | null = null;

  try {
    const messages = await buildMessages(ctx, turn);
    const built = buildChatGraph(ctx, {
      onToolStart: (name, label) => {
        // Separa o texto anterior à consulta do que vier depois dela.
        if (text && !text.endsWith('\n\n')) {
          text += '\n\n';
          emit('token', { text: '\n\n' });
        }
        emit('tool', { name, label });
      },
      onToolCall: (record) => toolCalls.push(record),
    });
    usage = built.usage;
    const stream = await built.graph.stream(
      { messages },
      { streamMode: 'messages', signal, recursionLimit: CHAT_RECURSION_LIMIT },
    );
    for await (const [chunk, metadata] of stream) {
      if ((metadata as { langgraph_node?: string }).langgraph_node !== 'agent') continue;
      const piece = chunkText(chunk);
      if (!piece) continue;
      text += piece;
      emit('token', { text: piece });
    }
    if (!text.trim()) throw new Error('Empty answer from the model.');
  } catch (error) {
    if (clientSignal.aborted) {
      status = 'INTERRUPTED';
    } else {
      status = 'FAILED';
      errorMessage = failureMessage(error, timeout.aborted);
      log.warn(
        { errorName: error instanceof Error ? error.name : 'unknown', timedOut: timeout.aborted },
        'falha no turno do chat',
      );
    }
  }

  let assistantMessageId: string | null = null;
  try {
    const db = getTenantPrisma(ctx);
    const saved = await db.$transaction(async (tx) => {
      const created = await repo.createMessage(tx, {
        sessionId: turn.sessionId,
        role: 'ASSISTANT',
        content: text.trim(),
        status,
        inputTokens: usage.inputTokens || null,
        outputTokens: usage.outputTokens || null,
        errorMessage,
      });
      await repo.updateSession(tx, turn.sessionId, { lastMessageAt: created.createdAt });
      return created;
    });
    assistantMessageId = saved.id;
  } catch (error) {
    // Ex.: a sessão foi excluída durante o turno.
    log.warn(
      { errorName: error instanceof Error ? error.name : 'unknown' },
      'resposta do chat não gravada',
    );
    if (status === 'COMPLETE') {
      status = 'FAILED';
      errorMessage = FAILURE_MESSAGES.generic;
    }
  } finally {
    await turn.release().catch(() => undefined);
  }

  if (status === 'COMPLETE' && assistantMessageId) {
    emit('done', {
      assistantMessageId,
      inputTokens: usage.inputTokens || null,
      outputTokens: usage.outputTokens || null,
    });
  } else if (status === 'FAILED') {
    emit('error', {
      message: errorMessage ?? FAILURE_MESSAGES.generic,
      ...(assistantMessageId ? { assistantMessageId } : {}),
    });
  }

  log.info(
    {
      sessionId: turn.sessionId,
      status,
      durationMs: Date.now() - startedAt,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      tools: toolCalls.map((call) => ({
        name: call.name,
        ok: call.ok,
        durationMs: call.durationMs,
      })),
    },
    'turno do chat concluído',
  );
  return { status, assistantMessageId };
}
