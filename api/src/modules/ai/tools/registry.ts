// Registro das tools do chat (PRD, seção 11.3). Cada tool é SOMENTE LEITURA e chama um service com
// o RequestContext do usuário (escopo de carteira e permissões aplicados pelo próprio service);
// nenhuma acessa o Prisma. O retorno sempre passa pelo envelope (mascaramento, limites e
// <dados_do_sistema>). Tools cujo service exige uma permissão que o papel não tem nem são
// oferecidas ao modelo.
import { tool, type StructuredToolInterface } from '@langchain/core/tools';
import { z } from 'zod';
import type { Action, Resource } from '@brokia/shared';
import { can } from '../../../shared/auth/assert-can.js';
import type { RequestContext } from '../../../shared/context/request-context.js';
import { AppError } from '../../../shared/errors/domain-errors.js';
import { envelope } from '../data-envelope.js';

/** Erro de parâmetro da tool: a mensagem (pt-BR) volta para o modelo corrigir a chamada. */
export class ToolInputError extends Error {}

type AnyPermission = { [R in Resource]: [R, Action<R>] }[Resource];

export interface AiToolDefinition<S extends z.ZodObject = z.ZodObject> {
  name: string;
  /** Rótulo do evento SSE `tool` (ex.: "Consultando apólices"). */
  label: string;
  description: string;
  /** Permissões exigidas (todas). */
  requires: AnyPermission[];
  schema: S;
  run: (ctx: RequestContext, input: z.infer<S>) => Promise<unknown>;
}

export function defineTool<S extends z.ZodObject>(def: AiToolDefinition<S>): AiToolDefinition {
  return def as unknown as AiToolDefinition;
}

// ---------- Validação dos argumentos (schemas simples para o modelo; regras aqui) ----------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function requireId(value: string | undefined, label = 'id'): string {
  if (!value || !UUID.test(value)) {
    throw new ToolInputError(`O parâmetro "${label}" precisa ser o identificador de um registro.`);
  }
  return value;
}

export function optionalId(value: string | undefined, label: string): string | undefined {
  return value ? requireId(value, label) : undefined;
}

export function optionalDate(value: string | undefined, label: string): string | undefined {
  if (!value) return undefined;
  if (!DATE.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new ToolInputError(`O parâmetro "${label}" precisa estar no formato AAAA-MM-DD.`);
  }
  return value;
}

export function optionalText(value: string | undefined): string | undefined {
  const text = value?.trim();
  return text ? text.slice(0, 100) : undefined;
}

/** Quantidade pedida pelo modelo, entre 1 e 50 (padrão 20). */
export function pageSize(limit: number | undefined, fallback = 20): number {
  if (!limit || !Number.isFinite(limit)) return fallback;
  return Math.min(50, Math.max(1, Math.trunc(limit)));
}

export const limitField = z
  .number()
  .optional()
  .describe('Quantidade máxima de registros (1 a 50; padrão 20).');

export const dateField = (what: string) =>
  z.string().optional().describe(`${what} (formato AAAA-MM-DD).`);

export const idField = (what: string) => z.string().describe(`Identificador (id) ${what}.`);

// ---------- Execução ----------

/** Mensagem devolvida ao modelo quando a consulta falha (sem detalhes internos). */
export function toolErrorMessage(error: unknown): string {
  if (error instanceof ToolInputError) return error.message;
  if (error instanceof AppError) {
    if (error.statusCode === 404) return 'Registro não encontrado ou fora do acesso deste usuário.';
    if (error.statusCode === 403) return 'O papel do usuário não permite esta consulta.';
    if (error.statusCode === 400 || error.statusCode === 422) {
      return 'Parâmetros inválidos para esta consulta.';
    }
  }
  return 'Não foi possível consultar os dados agora.';
}

export function isToolAllowed(ctx: RequestContext, def: AiToolDefinition): boolean {
  return def.requires.every(([resource, action]) => can(ctx, resource, action as never));
}

export interface ToolCallRecord {
  name: string;
  ok: boolean;
  durationMs: number;
}

/**
 * Tools do LangChain para o usuário do contexto. `onCall` recebe uma métrica por chamada (nome,
 * sucesso e duração; nunca o conteúdo).
 */
export function buildTools(
  ctx: RequestContext,
  definitions: readonly AiToolDefinition[],
  onCall?: (record: ToolCallRecord) => void,
): StructuredToolInterface[] {
  return definitions
    .filter((def) => isToolAllowed(ctx, def))
    .map((def) =>
      tool(
        async (input: unknown) => {
          const startedAt = Date.now();
          try {
            const result = await def.run(ctx, input as never);
            onCall?.({ name: def.name, ok: true, durationMs: Date.now() - startedAt });
            return envelope(result);
          } catch (error) {
            onCall?.({ name: def.name, ok: false, durationMs: Date.now() - startedAt });
            return envelope({ erro: toolErrorMessage(error) });
          }
        },
        { name: def.name, description: def.description, schema: def.schema },
      ),
    );
}
