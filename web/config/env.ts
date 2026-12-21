// Variáveis de ambiente do web, só no servidor (SSR e proxy). Ver env.schema.ts.
import 'server-only';
import { readEnv } from './env.schema';

export const env = readEnv();
