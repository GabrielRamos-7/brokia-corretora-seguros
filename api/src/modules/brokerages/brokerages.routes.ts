// Planos, cadastro e corretora atual (PRD, seção 9.2). Só HTTP: valida, chama o serviço e responde.
import {
  brokerageResponseSchema,
  brokerageUpdateBodySchema,
  messageResponseSchema,
  planResponseSchema,
  signupBodySchema,
} from '@brokia/shared';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requestMeta } from '../../shared/http/request-meta.js';
import * as service from './brokerages.service.js';

const TAG = 'Brokerage';

export const brokeragesRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/plans',
    {
      config: { public: true },
      schema: {
        tags: [TAG],
        summary: 'Available plans',
        response: { 200: z.array(planResponseSchema) },
      },
    },
    async () => service.listPlans(),
  );

  app.post(
    '/onboarding/signup',
    {
      config: {
        public: true,
        // PRD, seção 13.3: 5 cadastros por hora por IP.
        rateLimit: {
          max: 5,
          timeWindow: '1 hour',
          keyGenerator: (request: FastifyRequest) => `onboarding-ip:${request.ip}`,
        },
      },
      schema: {
        tags: [TAG],
        summary: 'Register the brokerage and its owner',
        description:
          'Creates the user, the brokerage, the `owner` membership and default data (lines, coverages and CRM pipeline) in a single transaction. Sign-in stays blocked until the email is verified. Only the `FREE` plan is available (others → 422).',
        body: signupBodySchema,
        response: { 201: messageResponseSchema },
      },
    },
    async (request, reply) => {
      const result = await service.signup(request.body, requestMeta(request));
      return reply.status(201).send(result);
    },
  );

  app.get(
    '/brokerages/current',
    {
      schema: {
        tags: [TAG],
        summary: 'Active brokerage data',
        response: { 200: brokerageResponseSchema },
      },
    },
    async (request) => service.getCurrent(request.ctx!),
  );

  app.patch(
    '/brokerages/current',
    {
      schema: {
        tags: [TAG],
        summary: 'Update the active brokerage registration data',
        description:
          'Only `owner` and `admin`. `cnpj`, `plan` and `status` are not editable (unknown fields → 400). An empty field or `null` clears the value.',
        body: brokerageUpdateBodySchema,
        response: { 200: brokerageResponseSchema },
      },
    },
    async (request) => service.updateCurrent(request.ctx!, request.body),
  );
};
