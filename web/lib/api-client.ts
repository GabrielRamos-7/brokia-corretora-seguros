// Cliente da API no navegador (PRD, seção 12.1): URLs SEMPRE relativas (/api/v1/...), cookies da
// sessão enviados pelo próprio navegador. Em desenvolvimento os rewrites do next.config levam
// /api/* até a API; em produção o Traefik faz isso.
import { ApiError, NETWORK_ERROR_MESSAGE, toApiError } from './api-error';

type Query = Record<string, string | number | boolean | null | undefined>;

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: Query): string {
  const url = path.startsWith('/api/') ? path : `/api/v1${path.startsWith('/') ? '' : '/'}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

/** Chama a API e devolve o JSON (ou `undefined` em 204). Erros viram ApiError. */
export async function api<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return (await apiWithStatus<T>(path, options)).data;
}

/**
 * Como `api`, mas devolve também o status HTTP: rotas idempotentes respondem 201 (criado) ou 200
 * (já existia), e a tela mostra mensagens diferentes (ex.: gerar apólice).
 */
export async function apiWithStatus<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<{ status: number; data: T }> {
  const { method = 'GET', body, query, signal } = options;
  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      credentials: 'same-origin',
      headers:
        body === undefined
          ? { accept: 'application/json' }
          : {
              accept: 'application/json',
              'content-type': 'application/json',
            },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR_MESSAGE);
  }
  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return { status: 204, data: undefined as T };
  const text = await response.text();
  return { status: response.status, data: (text ? JSON.parse(text) : undefined) as T };
}

export interface UploadOptions {
  /** Campos de texto enviados antes do arquivo. */
  fields: Record<string, string>;
  file: File;
  /** Progresso do envio, de 0 a 1. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

/**
 * Envio `multipart/form-data` com progresso (anexos, seção 12.5). Usa XMLHttpRequest porque o
 * `fetch` não informa o progresso do upload. Erros viram ApiError como em `api`.
 */
export function uploadFile<T>(path: string, options: UploadOptions): Promise<T> {
  const { fields, file, onProgress, signal } = options;
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append('file', file);

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', buildUrl(path));
    xhr.withCredentials = true;
    xhr.setRequestHeader('accept', 'application/json');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      const response = new Response(xhr.responseText || null, { status: xhr.status });
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve((xhr.responseText ? JSON.parse(xhr.responseText) : undefined) as T);
      } else {
        void toApiError(response).then(reject);
      }
    };
    xhr.onerror = () => reject(new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR_MESSAGE));
    xhr.onabort = () => reject(new DOMException('Upload cancelado.', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(form);
  });
}

/** Página no formato `Paginated<T>` da API (seção 5.6): `{ data, meta }`. */
export interface Paginated<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}
