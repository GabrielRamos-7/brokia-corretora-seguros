// Leitor de Server-Sent Events via fetch + ReadableStream (PRD, seção 6): mantém cookies, permite
// abortar e aceita POST com corpo JSON (chat); o EventSource nativo só faz GET e não devolve o
// status HTTP (401/403/409/429) para decidirmos o que fazer.
import { ApiError, toApiError } from './api-error';

export interface SseMessage {
  event: string;
  data: string;
  id?: string;
}

export interface SseOptions {
  signal: AbortSignal;
  method?: 'GET' | 'POST';
  /** Corpo JSON (só com POST). */
  body?: unknown;
  onOpen?: () => void;
  onMessage: (message: SseMessage) => void;
}

/** Conecta e lê o stream até o fim. Resolve quando o servidor fecha; rejeita em erro HTTP. */
export async function readSse(
  url: string,
  { signal, method = 'GET', body, onOpen, onMessage }: SseOptions,
) {
  const response = await fetch(url, {
    method,
    headers:
      body === undefined
        ? { accept: 'text/event-stream' }
        : { accept: 'text/event-stream', 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
  });
  if (!response.ok) throw await toApiError(response);
  if (!response.body) throw new ApiError(0, 'NETWORK_ERROR', 'Stream indisponível.');
  onOpen?.();

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    // Eventos separados por linha em branco; aceita \n e \r\n.
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? '';
    for (const block of blocks) {
      let event = 'message';
      let id: string | undefined;
      const data: string[] = [];
      for (const line of block.split(/\r?\n/)) {
        if (line === '' || line.startsWith(':')) continue; // comentário (`: ping`)
        const sep = line.indexOf(':');
        const field = sep === -1 ? line : line.slice(0, sep);
        const raw = sep === -1 ? '' : line.slice(sep + 1).replace(/^ /, '');
        if (field === 'event') event = raw;
        else if (field === 'data') data.push(raw);
        else if (field === 'id') id = raw;
      }
      if (data.length > 0) onMessage({ event, data: data.join('\n'), id });
    }
  }
}
