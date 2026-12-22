// Dados enviados ao modelo (PRD, seção 11.1): todo retorno de tool ou leitura de contexto passa
// por aqui. (1) Campos sensíveis são mascarados; (2) o volume é limitado (50 registros e 12.000
// caracteres por bloco, com `"truncado": true`); (3) o JSON vai dentro de <dados_do_sistema>, com
// as próprias tags escapadas para um texto vindo do banco não conseguir "fechar" o bloco.

export const MAX_RECORDS = 50;
export const MAX_BLOCK_CHARS = 12_000;
const MAX_STRING_CHARS = 1_500;

const TAG_PATTERN = /<\s*\/?\s*dados_do_sistema\s*>/gi;

/** Campos que nunca vão para o modelo (resumos anteriores, chaves internas de arquivo). */
const DROPPED_KEYS = new Set(['aiSummary', 'storageKey', 'passwordHash']);

const DOCUMENT_KEYS = /^(document|cpf|cnpj|stateRegistration|municipalRegistration)$/i;
const EMAIL_KEYS = /email/i;
const PHONE_KEYS = /(phone|mobile|whatsapp|telefone|celular)/i;
const SECRET_KEYS = /(pixKey|bankAccount|bankAgency|accountNumber|agencyNumber)/i;

/** CPF `***.456.789-**`; CNPJ `**.345.678/0001-**` (o meio fica, as pontas somem). */
export function maskDocument(value: string): string {
  const raw = value.replace(/[^0-9A-Za-z]/g, '');
  if (raw.length === 11) return `***.${raw.slice(3, 6)}.${raw.slice(6, 9)}-**`;
  if (raw.length === 14) return `**.${raw.slice(2, 5)}.${raw.slice(5, 8)}/${raw.slice(8, 12)}-**`;
  return raw.length > 4 ? `${'*'.repeat(raw.length - 4)}${raw.slice(-4)}` : '****';
}

/** `ma***@ex***.com` */
export function maskEmail(value: string): string {
  const [user = '', domain = ''] = value.split('@');
  const [host = '', ...rest] = domain.split('.');
  const keep = (s: string) => `${s.slice(0, 2)}***`;
  return `${keep(user)}@${keep(host)}${rest.length ? `.${rest.join('.')}` : ''}`;
}

/** Só os 4 últimos dígitos: `(**) *****-4321`. */
export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 4 ? `(**) *****-${digits.slice(-4)}` : '****';
}

function maskValue(key: string, value: string): string {
  if (DOCUMENT_KEYS.test(key)) return maskDocument(value);
  if (EMAIL_KEYS.test(key)) return maskEmail(value);
  if (PHONE_KEYS.test(key)) return maskPhone(value);
  if (SECRET_KEYS.test(key)) return '***';
  return value;
}

/** Copia o valor mascarando os campos sensíveis, cortando listas e textos longos. */
export function sanitize(value: unknown, key = ''): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === 'string') {
    const masked = maskValue(key, value);
    return masked.length > MAX_STRING_CHARS ? `${masked.slice(0, MAX_STRING_CHARS)}…` : masked;
  }
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.slice(0, MAX_RECORDS).map((item) => sanitize(item, key));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (DROPPED_KEYS.has(k)) continue;
      out[k] = sanitize(v, k);
    }
    return out;
  }
  return value;
}

/** Caminhos das listas do valor, da maior para a menor (em caracteres serializados). */
function largestArray(
  value: unknown,
): { holder: Record<string, unknown> | unknown[]; key: string | number; size: number } | null {
  let best: ReturnType<typeof largestArray> = null;
  const visit = (
    node: unknown,
    holder: Record<string, unknown> | unknown[] | null,
    key: string | number,
  ) => {
    if (Array.isArray(node)) {
      if (holder && node.length > 1) {
        const size = JSON.stringify(node).length;
        if (!best || size > best.size) best = { holder, key, size };
      }
      node.forEach((child, i) => visit(child, node, i));
    } else if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        visit(v, node as Record<string, unknown>, k);
      }
    }
  };
  visit(value, null, '');
  return best;
}

/**
 * Cabe em `maxChars`: corta pela metade a maior lista até caber. Se nem assim couber, devolve o
 * texto cortado. Marca `truncado: true` quando algo foi removido.
 */
export function fitToLimit(value: unknown, maxChars = MAX_BLOCK_CHARS): unknown {
  const root = { dados: value } as Record<string, unknown>;
  let truncated = false;
  for (let i = 0; i < 40 && JSON.stringify(root).length > maxChars; i++) {
    const target = largestArray(root);
    if (!target) break;
    const list = (target.holder as Record<string | number, unknown>)[target.key] as unknown[];
    (target.holder as Record<string | number, unknown>)[target.key] = list.slice(
      0,
      Math.max(1, Math.floor(list.length / 2)),
    );
    truncated = true;
  }
  const json = JSON.stringify(root.dados);
  if (json.length > maxChars) {
    return { truncado: true, conteudo: json.slice(0, maxChars) };
  }
  return truncated ? withTruncatedFlag(root.dados) : root.dados;
}

function withTruncatedFlag(value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>), truncado: true };
  }
  return { registros: value, truncado: true };
}

/** Escapa as tags do envelope que aparecerem dentro dos dados. */
export function escapeTags(text: string): string {
  return text.replace(TAG_PATTERN, (tag) => tag.replace(/</g, '‹').replace(/>/g, '›'));
}

/** Prepara um bloco de dados: mascara, limita, serializa e escapa (sem as tags externas). */
export function serializeData(value: unknown, maxChars = MAX_BLOCK_CHARS): string {
  return escapeTags(JSON.stringify(fitToLimit(sanitize(value), maxChars)));
}

/** Bloco pronto para o prompt ou para o retorno de uma tool. */
export function envelope(value: unknown, maxChars = MAX_BLOCK_CHARS): string {
  return `<dados_do_sistema>${serializeData(value, maxChars)}</dados_do_sistema>`;
}

/** Lista paginada → `{ total, registros, truncado? }` (o total diz se há mais que o devolvido). */
export function listPayload<T>(page: { data: T[]; meta: { total: number } }): {
  total: number;
  registros: T[];
} {
  return { total: page.meta.total, registros: page.data };
}
