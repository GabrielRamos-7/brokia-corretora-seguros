// Leitura e validação das variáveis de ambiente do web (PRD, seção 14).
// Este módulo é o ÚNICO leitor de process.env no web. O código da aplicação importa `config/env.ts`
// (que adiciona `server-only`); só o `next.config.ts` importa este arquivo diretamente, porque roda
// fora do grafo do React Server e não pode importar `server-only`.
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  API_INTERNAL_URL: z.url().optional(),
});

export interface WebEnv {
  NODE_ENV: 'development' | 'production' | 'test';
  isProduction: boolean;
  /**
   * URL interna da API (SSR e proxy), lida em runtime. NUNCA exposta ao navegador.
   * Em produção é obrigatória: a falta só é acusada no uso, porque o `next build` da imagem
   * roda sem ela.
   */
  readonly API_INTERNAL_URL: string;
}

/** URL usada em desenvolvimento quando API_INTERNAL_URL não está definida (o .env fica na raiz). */
const DEV_API_URL = 'http://localhost:3333';

export function readEnv(): WebEnv {
  const parsed = schema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    API_INTERNAL_URL: process.env.API_INTERNAL_URL || undefined,
  });
  if (!parsed.success) {
    throw new Error(`Variáveis de ambiente inválidas no web: ${z.prettifyError(parsed.error)}`);
  }
  const isProduction = parsed.data.NODE_ENV === 'production';
  const apiUrl = (
    parsed.data.API_INTERNAL_URL ?? (isProduction ? undefined : DEV_API_URL)
  )?.replace(/\/+$/, '');
  return {
    NODE_ENV: parsed.data.NODE_ENV,
    isProduction,
    get API_INTERNAL_URL() {
      if (!apiUrl) throw new Error('API_INTERNAL_URL é obrigatória em produção.');
      return apiUrl;
    },
  };
}
