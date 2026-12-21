// ÚNICO leitor de process.env da API (PRD, seção 14). Nenhum outro arquivo da aplicação lê process.env.
import { readFileSync } from 'node:fs';
import { z } from 'zod';

const SECRET_KEYS = [
  'BETTER_AUTH_SECRET',
  'POSTGRES_PASSWORD',
  'REDIS_PASSWORD',
  'GOOGLE_API_KEY',
  'RESEND_API_KEY',
  'DATABASE_URL',
] as const;

/** Lê NOME_FILE (Docker Secret) ou NOME; NOME_FILE vence quando os dois existem. */
function readSecret(name: string): string | undefined {
  const file = process.env[`${name}_FILE`];
  if (file) {
    try {
      return readFileSync(file, 'utf8').trim();
    } catch {
      throw new Error(`Não foi possível ler o arquivo de secret ${name}_FILE (${file}).`);
    }
  }
  return process.env[name];
}

/** Valores vazios no .env (CHAVE=) são tratados como ausentes, para que os padrões se apliquem. */
const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const opt = <T extends z.ZodType>(schema: T) => z.preprocess(emptyToUndefined, schema);

const csv = z.string().transform((v) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);
const hostname = z
  .string()
  .regex(/^\.?[a-z0-9.-]+$/i, 'Use apenas hostnames, sem esquema ou porta')
  .transform((h) => h.toLowerCase());
const booleanString = z.enum(['true', 'false']).transform((v) => v === 'true');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production']),
  LOG_LEVEL: opt(z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info')),
  HOST: opt(z.string().default('0.0.0.0')),
  PORT: opt(z.coerce.number().int().min(1).max(65535).default(3000)),
  APP_URL: z.url(),
  BETTER_AUTH_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET deve ter no mínimo 32 caracteres'),
  BETTER_AUTH_TRUSTED_ORIGINS: csv,
  CORS_ORIGINS: csv,
  ALLOWED_HOSTS: csv
    .pipe(z.array(hostname))
    .refine(
      (h) => h.includes('localhost') && h.includes('127.0.0.1'),
      'ALLOWED_HOSTS deve conter localhost e 127.0.0.1 (healthcheck interno)',
    ),
  TRUST_PROXY: opt(z.string().default('')),
  API_DOCS_ENABLED: opt(booleanString.default(true)),

  DATABASE_URL: opt(z.string().optional()),
  POSTGRES_HOST: opt(z.string().default('localhost')),
  POSTGRES_PORT: opt(z.coerce.number().int().default(5432)),
  POSTGRES_DB: z.string().min(1),
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  DATABASE_POOL_MAX: opt(z.coerce.number().int().min(1).default(10)),

  REDIS_HOST: z.string().min(1),
  REDIS_PORT: opt(z.coerce.number().int().default(6379)),
  REDIS_PASSWORD: z.string().min(1),

  GOOGLE_API_KEY: opt(z.string().optional()),
  AI_MODEL: z.string().min(1),

  RESEND_API_KEY: opt(z.string().optional()),
  EMAIL_FROM: z.string().min(1),
  EMAIL_TRANSPORT: opt(z.enum(['resend', 'log']).default('resend')),

  STORAGE_DIR: z.string().min(1),
  ATTACHMENT_MAX_BYTES: opt(
    z.coerce
      .number()
      .int()
      .positive()
      .default(20 * 1024 * 1024),
  ),
  REPORT_EXPORT_TTL_DAYS: opt(z.coerce.number().int().positive().default(7)),
  RENEWAL_LEAD_DAYS: opt(z.coerce.number().int().positive().default(60)),
  DASHBOARD_CACHE_TTL_SECONDS: opt(z.coerce.number().int().positive().default(60)),

  // Só o seed de demonstração lê estas chaves (PRD, seção 8.22).
  SEED_USER_PASSWORD: opt(z.string().optional()),
  ALLOW_PRODUCTION_SEED: opt(booleanString.default(false)),
});

type ParsedEnv = z.infer<typeof schema>;

export type Env = Omit<ParsedEnv, 'DATABASE_URL' | 'TRUST_PROXY'> & {
  DATABASE_URL: string;
  /** false = desligado; lista de IPs/CIDRs confiáveis para X-Forwarded-*. */
  TRUST_PROXY: false | string[];
  isProduction: boolean;
};

function finalize(data: ParsedEnv): Env {
  const databaseUrl =
    data.DATABASE_URL ??
    `postgresql://${encodeURIComponent(data.POSTGRES_USER)}:${encodeURIComponent(
      data.POSTGRES_PASSWORD,
    )}@${data.POSTGRES_HOST}:${data.POSTGRES_PORT}/${encodeURIComponent(data.POSTGRES_DB)}`;
  const trustProxy = data.TRUST_PROXY.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    ...data,
    DATABASE_URL: databaseUrl,
    TRUST_PROXY: trustProxy.length > 0 ? trustProxy : false,
    isProduction: data.NODE_ENV === 'production',
  };
}

/** Regras adicionais de produção (PRD, seção 14). */
function productionIssues(env: Env): string[] {
  if (!env.isProduction) return [];
  const issues: string[] = [];
  if (!env.BETTER_AUTH_URL.startsWith('https://')) issues.push('BETTER_AUTH_URL deve usar https.');
  if (!env.APP_URL.startsWith('https://')) issues.push('APP_URL deve usar https.');
  if (env.TRUST_PROXY === false) issues.push('TRUST_PROXY é obrigatório em produção.');
  if (env.EMAIL_TRANSPORT !== 'resend') issues.push('EMAIL_TRANSPORT deve ser resend em produção.');
  if (!env.RESEND_API_KEY) issues.push('RESEND_API_KEY é obrigatória em produção.');
  if (!env.GOOGLE_API_KEY) issues.push('GOOGLE_API_KEY é obrigatória em produção.');
  return issues;
}

function load(): Env {
  const raw: Record<string, unknown> = { ...process.env };
  for (const key of SECRET_KEYS) raw[key] = readSecret(key);

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    console.error('Configuração inválida:\n' + z.prettifyError(parsed.error));
    process.exit(1);
  }
  const env = finalize(parsed.data);
  const issues = productionIssues(env);
  if (issues.length > 0) {
    console.error(
      'Configuração inválida para produção:\n' + issues.map((i) => `✖ ${i}`).join('\n'),
    );
    process.exit(1);
  }
  return env;
}

export const env: Env = load();
