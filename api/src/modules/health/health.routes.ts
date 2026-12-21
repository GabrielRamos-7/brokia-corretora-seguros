// GET /health/ — sem banco, sem autenticação e sem rate limit (healthcheck do Docker e do Traefik).
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

const healthResponseSchema = z.object({
  status: z.literal('ok'),
  uptime: z.number().describe('Segundos desde o início do processo'),
});

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/health/',
    {
      config: { rateLimit: false },
      logLevel: 'warn',
      schema: {
        tags: ['Saúde'],
        summary: 'Verificar se a API está no ar',
        description: 'Não acessa o banco nem o Redis; responde enquanto o processo estiver vivo.',
        response: { 200: healthResponseSchema },
      },
    },
    async () => ({ status: 'ok' as const, uptime: Math.round(process.uptime()) }),
  );
};
