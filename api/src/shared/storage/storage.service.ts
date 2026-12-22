// Armazenamento de arquivos no volume `media` (PRD, seções 8.14 e 13.4).
//
// - Upload em streaming para `STORAGE_DIR/tmp/<uuid>`, calculando SHA-256, tamanho, os primeiros
//   bytes (assinatura) e se o conteúdo é UTF-8 válido sem bytes nulos (tipos texto).
// - `commit` move o temporário com `rename` atômico (mesmo volume) para
//   `STORAGE_DIR/attachments/<brokerageId>/<AAAA>/<MM>/<uuid>`, sem extensão.
// - O `storageKey` (`<brokerageId>/<AAAA>/<MM>/<uuid>`) NUNCA sai na API.
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream, type ReadStream } from 'node:fs';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { env } from '../../core/config/env.js';
import { PayloadTooLargeError } from '../errors/domain-errors.js';

const ROOT = path.resolve(env.STORAGE_DIR);
export const ATTACHMENTS_DIR = path.join(ROOT, 'attachments');
export const TEMP_DIR = path.join(ROOT, 'tmp');

/** Bytes guardados do começo do arquivo para conferir a assinatura (magic bytes). */
const HEAD_BYTES = 16;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const STORAGE_KEY = new RegExp(`^${UUID}/\\d{4}/\\d{2}/${UUID}$`);

export interface TempFile {
  tempPath: string;
  sizeBytes: number;
  sha256: string;
  /** Primeiros bytes do arquivo. */
  head: Buffer;
  /** Conteúdo é UTF-8 válido e sem bytes nulos (exigido dos tipos texto). */
  isPlainText: boolean;
}

/**
 * Grava o stream num temporário. Passou de `maxBytes` (ou o multipart truncou o arquivo pelo
 * limite) → apaga o temporário e lança 413.
 */
export async function writeTemp(
  source: Readable & { truncated?: boolean },
  maxBytes: number,
): Promise<TempFile> {
  await mkdir(TEMP_DIR, { recursive: true });
  const tempPath = path.join(TEMP_DIR, randomUUID());
  const hash = createHash('sha256');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let sizeBytes = 0;
  let head = Buffer.alloc(0);
  let isPlainText = true;

  const inspect = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      sizeBytes += chunk.length;
      if (sizeBytes > maxBytes) {
        callback(new PayloadTooLargeError());
        return;
      }
      hash.update(chunk);
      if (head.length < HEAD_BYTES) {
        head = Buffer.concat([head, chunk.subarray(0, HEAD_BYTES - head.length)]);
      }
      if (isPlainText) {
        try {
          decoder.decode(chunk, { stream: true });
          if (chunk.includes(0)) isPlainText = false;
        } catch {
          isPlainText = false;
        }
      }
      callback(null, chunk);
    },
  });

  try {
    await pipeline(source, inspect, createWriteStream(tempPath, { flags: 'wx', mode: 0o600 }));
    if (source.truncated) throw new PayloadTooLargeError();
    if (isPlainText) {
      try {
        decoder.decode(); // sequência multibyte incompleta no fim do arquivo
      } catch {
        isPlainText = false;
      }
    }
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }
  return { tempPath, sizeBytes, sha256: hash.digest('hex'), head, isPlainText };
}

export async function discardTemp(file: TempFile | null | undefined): Promise<void> {
  if (file) await rm(file.tempPath, { force: true });
}

function attachmentPath(storageKey: string): string {
  if (!STORAGE_KEY.test(storageKey)) throw new Error('Invalid storage key.');
  return path.join(ATTACHMENTS_DIR, ...storageKey.split('/'));
}

/** Move o temporário para o local definitivo do anexo e devolve o `storageKey`. */
export async function commitAttachment(
  file: TempFile,
  brokerageId: string,
  now: Date = new Date(),
): Promise<string> {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const storageKey = `${brokerageId}/${year}/${month}/${randomUUID()}`;
  const target = attachmentPath(storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  await rename(file.tempPath, target);
  return storageKey;
}

/** Stream de leitura do anexo; `null` se o arquivo não existe mais no volume. */
export async function openAttachment(storageKey: string): Promise<ReadStream | null> {
  const target = attachmentPath(storageKey);
  try {
    const info = await stat(target);
    if (!info.isFile()) return null;
  } catch {
    return null;
  }
  return createReadStream(target);
}

/** Apaga o arquivo físico do anexo (arquivo ausente é ignorado). */
export async function removeAttachment(storageKey: string): Promise<void> {
  await rm(attachmentPath(storageKey), { force: true });
}

// ---------- Exportações de relatórios (PRD, seção 8.16) ----------
// `STORAGE_DIR/reports/<brokerageId>/<uuid>`, sem extensão; o `storageKey` (`<brokerageId>/<uuid>`)
// nunca sai na API. O arquivo é gerado num temporário e movido com `rename` atômico.

export const REPORTS_DIR = path.join(ROOT, 'reports');
const REPORT_KEY = new RegExp(`^${UUID}/${UUID}$`);

function reportPath(storageKey: string): string {
  if (!REPORT_KEY.test(storageKey)) throw new Error('Invalid report storage key.');
  return path.join(REPORTS_DIR, ...storageKey.split('/'));
}

/** Caminho de um temporário novo para gerar uma exportação. */
export async function newReportTempPath(): Promise<string> {
  await mkdir(TEMP_DIR, { recursive: true });
  return path.join(TEMP_DIR, randomUUID());
}

/** Move o temporário para o local definitivo; devolve `storageKey` e tamanho. */
export async function commitReport(
  tempPath: string,
  brokerageId: string,
): Promise<{ storageKey: string; sizeBytes: number }> {
  const storageKey = `${brokerageId}/${randomUUID()}`;
  const target = reportPath(storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  await rename(tempPath, target);
  const info = await stat(target);
  return { storageKey, sizeBytes: info.size };
}

/** Stream do arquivo da exportação; `null` se ele não existe mais. */
export async function openReport(storageKey: string): Promise<ReadStream | null> {
  const target = reportPath(storageKey);
  try {
    const info = await stat(target);
    if (!info.isFile()) return null;
  } catch {
    return null;
  }
  return createReadStream(target);
}

/** Apaga o arquivo da exportação (ausente é ignorado). */
export async function removeReport(storageKey: string): Promise<void> {
  await rm(reportPath(storageKey), { force: true });
}

/** Apaga temporários (uploads e exportações interrompidos) mais velhos que `maxAgeMs`. */
export async function removeStaleTempFiles(maxAgeMs: number, now = Date.now()): Promise<number> {
  let names: string[];
  try {
    names = await readdir(TEMP_DIR);
  } catch {
    return 0; // pasta ainda não existe
  }
  let removed = 0;
  for (const name of names) {
    const target = path.join(TEMP_DIR, name);
    try {
      const info = await stat(target);
      if (info.isFile() && now - info.mtimeMs > maxAgeMs) {
        await rm(target, { force: true });
        removed += 1;
      }
    } catch {
      // removido por outro processo entre o readdir e o stat
    }
  }
  return removed;
}
