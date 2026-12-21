// GET /health/ — sem banco, sem autenticação e sem rate limit (healthcheck do Docker e do Traefik).
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

const healthResponseSchema = z.object({
  status: z.literal('ok'),
  uptime: z.number().describe('Seconds since the process started'),
});

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/health/',
    {
      config: { rateLimit: false },
      logLevel: 'warn',
      schema: {
        tags: ['Health'],
        summary: 'Check that the API is up',
        description: 'Does not access the database or Redis; responds while the process is alive.',
        response: { 200: healthResponseSchema },
      },
    },
    async () => ({ status: 'ok' as const, uptime: Math.round(process.uptime()) }),
  );
};
