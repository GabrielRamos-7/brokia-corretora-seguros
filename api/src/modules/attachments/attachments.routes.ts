// Anexos (PRD, seção 9.15). Só HTTP: lê o multipart (o arquivo vai em streaming para um
// temporário), chama um serviço e responde. O multipart só é aceito nas rotas deste plugin.
import multipart from '@fastify/multipart';
import {
  attachmentDownloadQuerySchema,
  attachmentListQuerySchema,
  attachmentResponseSchema,
} from '@brokia/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { env } from '../../core/config/env.js';
import { RequestValidationError } from '../../shared/errors/domain-errors.js';
import { errorResponses, noContentResponse } from '../../shared/http/error-responses.js';
import { pageResponseSchema, paginationQuerySchema } from '../../shared/http/pagination.js';
import { idParamsSchema } from '../../shared/http/params.js';
import { discardTemp, writeTemp, type TempFile } from '../../shared/storage/storage.service.js';
import * as service from './attachments.service.js';

const TAG = 'Attachments';
const OWNER_ACCESS =
  'Listing and downloading need read access to the owner record; uploading needs edit access (claims: open / add note). Owner outside the brokerage or the portfolio scope → 404.';

/** `filename*` (RFC 5987) com fallback ASCII em `filename`. */
function contentDisposition(type: 'inline' | 'attachment', name: string): string {
  const fallback = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export const attachmentsRoutes: FastifyPluginAsyncZod = async (app) => {
  await app.register(multipart, {
    limits: {
      fileSize: env.ATTACHMENT_MAX_BYTES,
      files: 1,
      fields: 5,
      fieldSize: 1024,
      parts: 6,
      headerPairs: 100,
    },
  });

  app.get(
    '/attachments',
    {
      schema: {
        tags: [TAG],
        summary: 'List the attachments of a record',
        description: `All roles. Newest first, without deleted ones. ${OWNER_ACCESS}`,
        querystring: paginationQuerySchema.extend(attachmentListQuerySchema.shape),
        response: { 200: pageResponseSchema(attachmentResponseSchema) },
      },
    },
    async (request) => service.list(request.ctx!, request.query),
  );

  app.post(
    '/attachments',
    {
      schema: {
        tags: [TAG],
        summary: 'Upload an attachment',
        description: `\`multipart/form-data\` with the fields \`ownerType\` (CLIENT, PROPOSAL, POLICY or CLAIM), \`ownerId\` and one file in \`file\`. Allowed: pdf, jpg/jpeg, png, webp, doc, docx, xls, xlsx, csv, txt and xml; extension, MIME type and content signature must match (otherwise 415). Up to ${Math.round(env.ATTACHMENT_MAX_BYTES / 1024 / 1024)} MB and 1 file per request (413). ${OWNER_ACCESS}`,
        consumes: ['multipart/form-data'],
        response: { 201: attachmentResponseSchema, ...errorResponses(400, 404, 413, 415) },
      },
    },
    async (request, reply) => {
      const fields: Record<string, string> = {};
      let file: TempFile | null = null;
      let filename = '';
      let mimeType = '';
      let wrongField = false;

      try {
        for await (const part of request.parts()) {
          if (part.type === 'file') {
            if (part.fieldname !== 'file') {
              wrongField = true;
              part.file.resume();
              continue;
            }
            filename = part.filename;
            mimeType = part.mimetype;
            file = await writeTemp(part.file, env.ATTACHMENT_MAX_BYTES);
          } else {
            fields[part.fieldname] = String(part.value);
          }
        }
      } catch (error) {
        await discardTemp(file);
        throw error;
      }

      const owner = attachmentListQuerySchema.safeParse(fields);
      if (!file || wrongField || !owner.success) {
        await discardTemp(file);
        const details = owner.success
          ? []
          : owner.error.issues.map((issue) => ({
              path: ['body', ...issue.path].join('.'),
              message: issue.message,
            }));
        if (!file || wrongField) {
          details.push({ path: 'body.file', message: 'Send one file in the "file" field.' });
        }
        throw new RequestValidationError(details);
      }

      const attachment = await service.upload(request.ctx!, {
        ...owner.data,
        filename,
        mimeType,
        file,
      });
      return reply.status(201).send(attachment);
    },
  );

  app.get(
    '/attachments/:id/download',
    {
      schema: {
        tags: [TAG],
        summary: 'Download an attachment',
        description: `The only way to get the file. Sent as \`attachment\`, or \`inline\` with \`?inline=true\` (PDF and images only), with \`X-Content-Type-Options: nosniff\`, \`Cache-Control: private, no-store\` and \`Content-Security-Policy: sandbox\`. Audited. ${OWNER_ACCESS}`,
        params: idParamsSchema,
        querystring: attachmentDownloadQuerySchema,
        // Stream binário: o Fastify não serializa streams; o schema só documenta.
        response: { 200: z.any().describe('File content (binary).') },
      },
    },
    async (request, reply) => {
      const file = await service.download(request.ctx!, request.params.id, request.query.inline);
      return reply
        .header('Content-Type', file.mimeType)
        .header('Content-Length', String(file.sizeBytes))
        .header(
          'Content-Disposition',
          contentDisposition(file.inline ? 'inline' : 'attachment', file.originalName),
        )
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .header('Content-Security-Policy', 'sandbox')
        .send(file.stream);
    },
  );

  app.delete(
    '/attachments/:id',
    {
      schema: {
        tags: [TAG],
        summary: 'Delete an attachment',
        description:
          'Soft delete (the file is removed by the maintenance job 30 days later). Owner, admin and manager delete any attachment; the other roles only the ones they uploaded (403). Needs read access to the owner record (404).',
        params: idParamsSchema,
        response: noContentResponse,
      },
    },
    async (request, reply) => {
      await service.remove(request.ctx!, request.params.id);
      return reply.status(204).send(null);
    },
  );
};
