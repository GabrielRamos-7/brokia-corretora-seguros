// Chat com IA (PRD, seções 9.17 e 11.3). Só HTTP: valida, chama o serviço e responde. O envio de
// mensagem responde em SSE; erros antes do stream (404, 409, 429) ainda saem como JSON.
import {
  chatMessageCreateBodySchema,
  chatSessionCreateBodySchema,
  chatSessionDetailQuerySchema,
  chatSessionDetailResponseSchema,
  chatSessionResponseSchema,
  chatSessionUpdateBodySchema,
} from '@brokia/shared';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { rateLimitKey } from '../../core/plugins/security.js';
import { errorResponses, noContentResponse } from '../../shared/http/error-responses.js';
import { pageResponseSchema, paginationQuerySchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import { openSse } from '../../shared/http/sse.js';
import * as service from './chat.service.js';

const TAG = 'Chat';
const OWNER = 'Only the owner of the session (sessions of other users → 404).';

/** PRD, seção 13.3: 10 mensagens por minuto por usuário. */
const MESSAGE_RATE_LIMIT = {
  max: 10,
  timeWindow: '1 minute',
  keyGenerator: (request: FastifyRequest) => `chat-message:${rateLimitKey(request)}`,
};

export const chatRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/chat/sessions',
    {
      schema: {
        tags: [TAG],
        summary: 'List my chat sessions',
        description: 'All roles; only the sessions of the current user, most recent first.',
        querystring: paginationQuerySchema,
        response: { 200: pageResponseSchema(chatSessionResponseSchema) },
      },
    },
    async (request) => service.listSessions(request.ctx!, request.query),
  );

  app.post(
    '/chat/sessions',
    {
      schema: {
        tags: [TAG],
        summary: 'Create a chat session',
        description:
          'All roles. Without `title`, the session is called "Nova conversa" until the first message, whose first 60 characters become the title.',
        body: chatSessionCreateBodySchema,
        response: { 201: chatSessionResponseSchema },
      },
    },
    async (request, reply) => {
      const session = await service.createSession(request.ctx!, request.body);
      return reply.status(201).send(session);
    },
  );

  app.get(
    '/chat/sessions/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Chat session with messages',
        description: `${OWNER} Messages in chronological order: the latest \`limit\` (default 50), or those older than the message \`before\`. \`hasMore\` tells whether older messages exist.`,
        params: idParamsSchema,
        querystring: chatSessionDetailQuerySchema,
        response: { 200: chatSessionDetailResponseSchema },
      },
    },
    async (request) => service.getSession(request.ctx!, request.params.id, request.query),
  );

  app.patch(
    '/chat/sessions/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Rename a chat session',
        description: OWNER,
        params: idParamsSchema,
        body: chatSessionUpdateBodySchema,
        response: { 200: chatSessionResponseSchema },
      },
    },
    async (request) => service.updateSession(request.ctx!, request.params.id, request.body),
  );

  app.delete(
    '/chat/sessions/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Delete a chat session',
        description: `${OWNER} Deletes the messages too.`,
        params: idParamsSchema,
        response: noContentResponse,
      },
    },
    async (request, reply) => {
      await service.deleteSession(request.ctx!, request.params.id);
      return reply.status(204).send(null);
    },
  );

  app.post(
    '/chat/sessions/:id/messages',
    {
      config: { rateLimit: MESSAGE_RATE_LIMIT },
      schema: {
        tags: [TAG],
        summary: 'Send a message (SSE answer)',
        description: `${OWNER} Saves the message and answers with \`text/event-stream\`: \`message\` { userMessageId } right after saving, \`tool\` { name, label } on each data lookup, \`token\` { text } for each generated piece, \`done\` { assistantMessageId, inputTokens, outputTokens } after saving the answer, or \`error\` { message } (pt-BR; the partial answer is saved as FAILED). \`: ping\` every 20 s. If the client disconnects, the partial answer is saved as INTERRUPTED. One answer at a time per session: 409 while the previous one is running. Read-only tools, limited to the role and portfolio of the user. Limited to 10 messages per minute per user.`,
        params: idParamsSchema,
        body: chatMessageCreateBodySchema,
        response: { ...errorResponses(409) },
      },
    },
    async (request, reply) => {
      const ctx = request.ctx!;
      // Sessão, trava e mensagem do usuário antes do stream: os erros ainda viram JSON.
      const turn = await service.startTurn(ctx, request.params.id, request.body.content);

      const stream = openSse(request, reply);
      const disconnected = new AbortController();
      stream.onClose(() => disconnected.abort());
      stream.send('message', { userMessageId: turn.userMessageId });

      try {
        await service.runTurn(
          ctx,
          turn,
          (event, data) => stream.send(event, data),
          disconnected.signal,
          request.log,
        );
      } finally {
        await turn.release().catch(() => undefined);
        stream.close();
      }
    },
  );
};
