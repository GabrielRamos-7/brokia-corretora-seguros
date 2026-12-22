// Contratos do chat com IA (PRD, seções 8.18, 9.17 e 11.3). Sessões por usuário e corretora; só o
// próprio usuário as vê. A resposta do assistente é transmitida por SSE (`text/event-stream`).
import { z } from 'zod';

export const CHAT_MESSAGE_MAX_LENGTH = 4000;
export const CHAT_TITLE_MAX_LENGTH = 60;

export const CHAT_ROLES = ['USER', 'ASSISTANT'] as const;
export const chatRoleSchema = z.enum(CHAT_ROLES);
export type ChatRole = z.infer<typeof chatRoleSchema>;

export const CHAT_MESSAGE_STATUSES = ['COMPLETE', 'INTERRUPTED', 'FAILED'] as const;
export const chatMessageStatusSchema = z.enum(CHAT_MESSAGE_STATUSES);
export type ChatMessageStatus = z.infer<typeof chatMessageStatusSchema>;

const titleSchema = z.string().trim().min(1).max(CHAT_TITLE_MAX_LENGTH);

export const chatSessionCreateBodySchema = z.object({ title: titleSchema.optional() }).strict();
export type ChatSessionCreateBody = z.infer<typeof chatSessionCreateBodySchema>;

export const chatSessionUpdateBodySchema = z.object({ title: titleSchema }).strict();
export type ChatSessionUpdateBody = z.infer<typeof chatSessionUpdateBodySchema>;

export const chatMessageCreateBodySchema = z
  .object({ content: z.string().trim().min(1).max(CHAT_MESSAGE_MAX_LENGTH) })
  .strict();
export type ChatMessageCreateBody = z.infer<typeof chatMessageCreateBodySchema>;

/** Mensagens mais antigas que `before` (id de mensagem), até `limit`. */
export const chatSessionDetailQuerySchema = z.object({
  before: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ChatSessionDetailQuery = z.infer<typeof chatSessionDetailQuerySchema>;

export const chatSessionResponseSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  lastMessageAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});
export type ChatSessionResponse = z.infer<typeof chatSessionResponseSchema>;

export const chatMessageResponseSchema = z.object({
  id: z.uuid(),
  role: chatRoleSchema,
  content: z.string(),
  status: chatMessageStatusSchema,
  /** Motivo da falha (pt-BR) quando `status` é FAILED. */
  errorMessage: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type ChatMessageResponse = z.infer<typeof chatMessageResponseSchema>;

export const chatSessionDetailResponseSchema = z.object({
  session: chatSessionResponseSchema,
  /** Em ordem cronológica (mais antiga primeiro). */
  messages: z.array(chatMessageResponseSchema),
  /** Há mensagens mais antigas que a primeira devolvida. */
  hasMore: z.boolean(),
});
export type ChatSessionDetailResponse = z.infer<typeof chatSessionDetailResponseSchema>;

// ---------- Eventos SSE de POST /chat/sessions/:id/messages (seção 11.3) ----------

export const CHAT_STREAM_EVENTS = ['message', 'tool', 'token', 'done', 'error'] as const;
export type ChatStreamEvent = (typeof CHAT_STREAM_EVENTS)[number];

export interface ChatStreamEventData {
  message: { userMessageId: string };
  tool: { name: string; label: string };
  token: { text: string };
  done: { assistantMessageId: string; inputTokens: number | null; outputTokens: number | null };
  error: { message: string; assistantMessageId?: string };
}
