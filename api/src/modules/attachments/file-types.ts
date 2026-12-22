// Allowlist e assinatura dos anexos (PRD, seção 8.14). Extensão e MIME precisam bater com a
// allowlist e o conteúdo precisa confirmar o tipo; qualquer divergência → 415.
import { ATTACHMENT_TYPES, type AttachmentExtension } from '@brokia/shared';
import type { TempFile } from '../../shared/storage/storage.service.js';

const MAX_NAME_LENGTH = 200;

const startsWith = (head: Buffer, bytes: number[], offset = 0) =>
  bytes.every((byte, index) => head[offset + index] === byte);

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

const PDF = ascii('%PDF');
const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47];
const RIFF = ascii('RIFF');
const WEBP = ascii('WEBP');
const ZIP = [0x50, 0x4b, 0x03, 0x04]; // OOXML (docx, xlsx)
const OLE = [0xd0, 0xcf, 0x11, 0xe0]; // doc, xls

const SIGNATURES: Record<AttachmentExtension, (file: TempFile) => boolean> = {
  pdf: (file) => startsWith(file.head, PDF),
  jpg: (file) => startsWith(file.head, JPEG),
  jpeg: (file) => startsWith(file.head, JPEG),
  png: (file) => startsWith(file.head, PNG),
  webp: (file) => startsWith(file.head, RIFF) && startsWith(file.head, WEBP, 8),
  docx: (file) => startsWith(file.head, ZIP),
  xlsx: (file) => startsWith(file.head, ZIP),
  doc: (file) => startsWith(file.head, OLE),
  xls: (file) => startsWith(file.head, OLE),
  csv: (file) => file.isPlainText,
  txt: (file) => file.isPlainText,
  xml: (file) => file.isPlainText,
};

/** Extensão em minúsculas, se estiver na allowlist. */
export function allowedExtension(filename: string): AttachmentExtension | null {
  const match = /\.([a-z0-9]+)$/i.exec(filename);
  const extension = match?.[1]?.toLowerCase();
  return extension && extension in ATTACHMENT_TYPES ? (extension as AttachmentExtension) : null;
}

/**
 * Confere extensão, MIME declarado e conteúdo. Devolve o MIME canônico (o que é gravado e
 * servido no download) ou `null` quando o arquivo não é aceito. Arquivo vazio nunca é aceito.
 */
export function resolveMimeType(
  filename: string,
  declaredMime: string,
  file: TempFile,
): string | null {
  const extension = allowedExtension(filename);
  if (!extension || file.sizeBytes === 0) return null;
  const type = ATTACHMENT_TYPES[extension];
  const mime = declaredMime.split(';')[0]!.trim().toLowerCase();
  if (!(type.accepted as readonly string[]).includes(mime)) return null;
  return SIGNATURES[extension](file) ? type.mime : null;
}

/**
 * Nome original sanitizado: sem caminho, sem caracteres de controle, até 200 caracteres
 * (preservando a extensão).
 */
export function sanitizeFileName(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? '';
  const clean = base
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const name = clean.replace(/^\.+/, '') || 'arquivo';
  if (name.length <= MAX_NAME_LENGTH) return name;
  const dot = name.lastIndexOf('.');
  const extension = dot > 0 && name.length - dot <= 10 ? name.slice(dot) : '';
  return name.slice(0, MAX_NAME_LENGTH - extension.length) + extension;
}
