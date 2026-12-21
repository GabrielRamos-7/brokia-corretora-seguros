// Planos, cadastro e corretora atual (PRD, seção 9.2). Só HTTP: valida, chama o serviço e responde.
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requestMeta } from '../../shared/http/request-meta.js';
import {
  brokerageResponseSchema,
  brokerageUpdateBodySchema,
  messageResponseSchema,
  planResponseSchema,
  signupBodySchema,
} from './brokerages.schemas.js';
import * as service from './brokerages.service.js';

const TAG = 'Corretora';

export const brokeragesRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/plans',
    {
      config: { public: true },
      schema: {
        tags: [TAG],
        summary: 'Planos disponíveis',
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
        summary: 'Cadastro da corretora e do usuário dono',
        description:
          'Cria usuário, corretora, associação `owner` e dados padrão (ramos, coberturas e funil do CRM) numa única transação. O login fica bloqueado até a verificação do e-mail. Só o plano `FREE` está disponível (outros → 422).',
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
        summary: 'Dados da corretora ativa',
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
        summary: 'Alterar dados cadastrais da corretora ativa',
        description:
          'Só `owner` e `admin`. `cnpj`, `plan` e `status` não são editáveis (campos desconhecidos → 400). Campo vazio ou `null` limpa o valor.',
        body: brokerageUpdateBodySchema,
        response: { 200: brokerageResponseSchema },
      },
    },
    async (request) => service.updateCurrent(request.ctx!, request.body),
  );
};
