// Server-Sent Events (PRD, seções 9.18 e 11.3): headers fixos, heartbeat de 20 s e encerramento
// de todas as conexões no shutdown (senão o `app.close()` esperaria cada stream até o timeout).
import type { FastifyReply, FastifyRequest } from 'fastify';

export const SSE_HEARTBEAT_MS = 20_000;

export interface SseStream {
  /** Envia um evento nomeado com dados JSON. Ignorado depois do encerramento. */
  send(event: string, data: unknown): void;
  /** Linha de comentário (`: texto`), usada no heartbeat. */
  comment(text: string): void;
  /** Encerra a resposta (idempotente). */
  close(): void;
  /** Callback executado uma vez quando a conexão termina (cliente, servidor ou shutdown). */
  onClose(listener: () => void): void;
  readonly closed: boolean;
}

const openStreams = new Set<SseStream>();

/**
 * Assume a resposta (`reply.hijack()`) e abre o stream. Depois desta chamada a rota não pode
 * mais usar `reply.send()`: hooks `onSend` do Fastify não rodam, então os headers de segurança
 * necessários são escritos aqui.
 */
export function openSse(
  request: FastifyRequest,
  reply: FastifyReply,
  options: { heartbeatMs?: number } = {},
): SseStream {
  reply.hijack();
  const raw = reply.raw;
  raw.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff',
    'x-request-id': request.id,
  });
  raw.flushHeaders();

  let closed = false;
  const listeners: Array<() => void> = [];

  const write = (chunk: string) => {
    if (!closed && !raw.writableEnded) raw.write(chunk);
  };

  const finish = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    openStreams.delete(stream);
    for (const listener of listeners.splice(0)) {
      try {
        listener();
      } catch (error) {
        request.log.error({ err: error }, 'falha ao encerrar stream SSE');
      }
    }
    if (!raw.writableEnded) raw.end();
  };

  const stream: SseStream = {
    send(event, data) {
      write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    comment(text) {
      write(`: ${text}\n\n`);
    },
    close: finish,
    onClose(listener) {
      if (closed) listener();
      else listeners.push(listener);
    },
    get closed() {
      return closed;
    },
  };

  const heartbeat = setInterval(
    () => stream.comment('ping'),
    options.heartbeatMs ?? SSE_HEARTBEAT_MS,
  );
  heartbeat.unref();
  // O 'close' da RESPOSTA indica a conexão encerrada pelo cliente. O do request não serve: em POST
  // ele sai logo depois da leitura do corpo (Node ≥ 16) e fecharia o stream do chat na hora.
  raw.on('close', finish);
  raw.on('error', finish);
  openStreams.add(stream);

  // Reconexão do EventSource em 5 s e um primeiro comentário para liberar proxies.
  write('retry: 5000\n\n');
  stream.comment('connected');
  return stream;
}

/** Encerra todos os streams abertos nesta instância (hook `preClose` da API). */
export function closeAllSseStreams(): void {
  for (const stream of [...openStreams]) stream.close();
}

export function openSseCount(): number {
  return openStreams.size;
}
