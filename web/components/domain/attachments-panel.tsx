'use client';

// Anexos de um registro (PRD, seções 8.14, 9.15 e 12.5): arrastar e soltar (ou escolher), envio
// um a um com barra de progresso, lista paginada com abrir (PDF e imagens), baixar e excluir.
// Derivado do DS e documentado em "Componentes da aplicação". A conferência de extensão e tamanho
// aqui é só de formato, para avisar antes de enviar; a API confere tipo, assinatura e limite.
import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type DragEvent } from 'react';
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_TYPES,
  DEFAULT_ATTACHMENT_MAX_BYTES,
  INLINE_ATTACHMENT_MIME_TYPES,
  type AttachmentOwnerType,
  type AttachmentResponse,
} from '@brokia/shared';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useMeData } from '@/hooks/use-me';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceList, useResourceMutation } from '@/hooks/use-resource';
import { uploadFile } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { cn } from '@/lib/cn';
import { formatDateTime, formatFileSize } from '@/lib/format';
import { RESOURCES, type ResourceName } from '@/lib/query-client';

const PAGE_SIZE = 10;
const MAX_MB = Math.round(DEFAULT_ATTACHMENT_MAX_BYTES / 1024 / 1024);
const EXTENSIONS = Object.keys(ATTACHMENT_TYPES).map((ext) => ext.toUpperCase());

/** Recurso do dono, cujo detalhe (contadores) muda junto com os anexos. */
const OWNER_RESOURCE: Partial<Record<AttachmentOwnerType, ResourceName>> = {
  CLIENT: RESOURCES.clients,
  PROPOSAL: RESOURCES.proposals,
  POLICY: RESOURCES.policies,
  CLAIM: RESOURCES.claims,
};

interface QueuedUpload {
  id: number;
  name: string;
  size: number;
  progress: number;
  error: string | null;
}

function fileIcon(mimeType: string): IconName {
  if (mimeType.startsWith('image/')) return 'lucide:file-image';
  if (mimeType === 'application/pdf') return 'lucide:file-text';
  if (mimeType.includes('sheet') || mimeType.includes('excel') || mimeType === 'text/csv') {
    return 'lucide:file-spreadsheet';
  }
  return 'lucide:file';
}

/** Aviso de formato antes do envio (extensão da lista e tamanho máximo). */
function precheck(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!(ext in ATTACHMENT_TYPES)) {
    return `Tipo de arquivo não permitido. Use ${EXTENSIONS.join(', ')}.`;
  }
  if (file.size > DEFAULT_ATTACHMENT_MAX_BYTES) return `Arquivo maior que ${MAX_MB} MB.`;
  if (file.size === 0) return 'Arquivo vazio.';
  return null;
}

function downloadUrl(id: string, inline = false) {
  return `/api/v1/attachments/${id}/download${inline ? '?inline=true' : ''}`;
}

export interface AttachmentsPanelProps {
  ownerType: AttachmentOwnerType;
  ownerId: string;
  /** Pode enviar (edição do registro dono). */
  canUpload: boolean;
  /** Texto de apoio do cabeçalho. */
  description?: string;
}

export function AttachmentsPanel({
  ownerType,
  ownerId,
  canUpload,
  description,
}: AttachmentsPanelProps) {
  const queryClient = useQueryClient();
  const me = useMeData();
  const { can } = usePermissions();
  const inputId = useId();
  const nextId = useRef(1);
  const [page, setPage] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [queue, setQueue] = useState<QueuedUpload[]>([]);
  const [removing, setRemoving] = useState<AttachmentResponse | null>(null);
  const busy = useRef(false);
  const pending = useRef<{ id: number; file: File }[]>([]);

  const list = useResourceList<AttachmentResponse>(RESOURCES.attachments, {
    ownerType,
    ownerId,
    page,
    pageSize: PAGE_SIZE,
  });
  const ownerResource = OWNER_RESOURCE[ownerType];

  const refresh = () =>
    Promise.all(
      [RESOURCES.attachments, ownerResource]
        .filter(Boolean)
        .map((name) => queryClient.invalidateQueries({ queryKey: [name] })),
    );

  const patch = (id: number, changes: Partial<QueuedUpload>) =>
    setQueue((items) => items.map((item) => (item.id === id ? { ...item, ...changes } : item)));

  // Envia a fila um arquivo por vez (a API aceita um por requisição).
  const drain = async () => {
    if (busy.current) return;
    busy.current = true;
    let sent = 0;
    while (pending.current.length > 0) {
      const next = pending.current.shift()!;
      try {
        await uploadFile<AttachmentResponse>('/attachments', {
          fields: { ownerType, ownerId },
          file: next.file,
          onProgress: (fraction) => patch(next.id, { progress: fraction }),
        });
        sent += 1;
        setQueue((items) => items.filter((item) => item.id !== next.id));
      } catch (error) {
        patch(next.id, { error: errorMessage(error), progress: 0 });
      }
    }
    busy.current = false;
    if (sent > 0) {
      setPage(1);
      await refresh();
      toast.success(sent === 1 ? 'Anexo enviado.' : `${sent} anexos enviados.`);
    }
  };

  const addFiles = (files: FileList | File[]) => {
    const entries = Array.from(files).map((file) => ({
      id: nextId.current++,
      file,
      problem: precheck(file),
    }));
    if (entries.length === 0) return;
    setQueue((items) => [
      ...items,
      ...entries.map(({ id, file, problem }) => ({
        id,
        name: file.name,
        size: file.size,
        progress: 0,
        error: problem,
      })),
    ]);
    pending.current.push(
      ...entries.filter((entry) => !entry.problem).map(({ id, file }) => ({ id, file })),
    );
    void drain();
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length > 0) addFiles(event.dataTransfer.files);
  };

  const remove = useResourceMutation<void, AttachmentResponse>(
    RESOURCES.attachments,
    (attachment) => ({ path: `/attachments/${attachment.id}`, method: 'DELETE' }),
    {
      alsoInvalidate: ownerResource ? [ownerResource] : [],
      onSuccess: () => {
        setRemoving(null);
        toast.success('Anexo excluído.');
      },
      onError: (error) => {
        setRemoving(null);
        toast.error(errorMessage(error));
      },
    },
  );

  const canDelete = (attachment: AttachmentResponse) =>
    can('attachment', 'delete-any') ||
    (can('attachment', 'delete') && attachment.uploadedBy?.id === me.user.id);

  const rows = list.data?.data ?? [];
  const total = list.data?.meta.total ?? 0;

  return (
    <Card>
      <CardHeader
        title="Anexos"
        description={
          description ??
          `PDF, imagens, planilhas e documentos de texto, até ${MAX_MB} MB por arquivo.`
        }
      />

      {canUpload && (
        <label
          htmlFor={inputId}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'group/drop relative mb-6 flex cursor-pointer flex-col items-center gap-3 rounded-tile border-2 border-dashed px-6 py-8 text-center transition-all duration-300',
            'has-focus-visible:border-emerald-500/60 has-focus-visible:ring-4 has-focus-visible:ring-emerald-500/10',
            dragging
              ? 'border-emerald-500 bg-emerald-50'
              : 'border-forest-900/10 bg-forest-50/60 hover:border-emerald-500/40 hover:bg-emerald-50/50',
          )}
        >
          <span
            className={cn(
              'flex size-12 items-center justify-center rounded-2xl border border-forest-900/5 bg-white text-forest-600 shadow-sm transition-all duration-300',
              'group-hover/drop:-translate-y-1 group-hover/drop:text-emerald-700',
              dragging && '-translate-y-1 text-emerald-700',
            )}
          >
            <Icon name="lucide:cloud-upload" size={24} />
          </span>
          <span className="text-sm font-medium text-forest-950">
            {dragging ? 'Solte para enviar' : 'Arraste arquivos ou clique para escolher'}
          </span>
          <span className="text-xs text-forest-600">
            {EXTENSIONS.join(' · ')} · até {MAX_MB} MB
          </span>
          <input
            id={inputId}
            type="file"
            multiple
            accept={ATTACHMENT_ACCEPT}
            className="sr-only"
            onChange={(event) => {
              if (event.target.files) addFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </label>
      )}

      {queue.length > 0 && (
        <ul className="mb-6 flex flex-col gap-2" aria-label="Envios em andamento">
          {queue.map((item) => (
            <li
              key={item.id}
              className={cn(
                'flex items-center gap-3 rounded-2xl border px-4 py-3',
                item.error
                  ? 'border-danger-200 bg-danger-50'
                  : 'border-forest-900/5 bg-forest-50/60',
              )}
            >
              <Icon
                name={item.error ? 'lucide:circle-alert' : 'lucide:loader-circle'}
                size={18}
                className={cn(
                  'shrink-0',
                  item.error ? 'text-danger-600' : 'animate-spin text-emerald-600',
                )}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-sm text-forest-950">{item.name}</span>
                  <span className="shrink-0 font-mono text-xs text-forest-600">
                    {item.error ? formatFileSize(item.size) : `${Math.round(item.progress * 100)}%`}
                  </span>
                </div>
                {item.error ? (
                  <p className="mt-0.5 text-xs font-medium text-danger-700">{item.error}</p>
                ) : (
                  <div
                    role="progressbar"
                    aria-label={`Enviando ${item.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(item.progress * 100)}
                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-forest-100"
                  >
                    <div
                      className="h-full rounded-full bg-linear-to-r from-emerald-300 to-emerald-500 transition-[width] duration-200"
                      style={{ width: `${Math.max(4, item.progress * 100)}%` }}
                    />
                  </div>
                )}
              </div>
              {item.error && (
                <button
                  type="button"
                  aria-label={`Dispensar ${item.name}`}
                  onClick={() => setQueue((items) => items.filter((i) => i.id !== item.id))}
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-danger-700 transition-colors hover:bg-danger-200/40"
                >
                  <Icon name="lucide:x" size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {list.isPending ? (
        <div aria-busy="true" aria-label="Carregando anexos" className="flex flex-col gap-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : list.isError ? (
        <EmptyState
          icon="lucide:circle-alert"
          title="Não foi possível carregar os anexos"
          description={errorMessage(list.error)}
          action={
            <Button variant="secondary" icon="lucide:refresh-cw" onClick={() => list.refetch()}>
              Tentar de novo
            </Button>
          }
          className="py-8"
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="lucide:paperclip"
          title="Nenhum anexo"
          description={
            canUpload
              ? 'Envie documentos, fotos e comprovantes para guardar junto do registro.'
              : 'Ainda não há documentos anexados a este registro.'
          }
          className="py-8"
        />
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-forest-900/5" aria-label="Anexos">
            {rows.map((attachment) => {
              const inline = (INLINE_ATTACHMENT_MIME_TYPES as readonly string[]).includes(
                attachment.mimeType,
              );
              return (
                <li key={attachment.id} className="flex items-center gap-3 py-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-600">
                    <Icon name={fileIcon(attachment.mimeType)} size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <a
                      href={downloadUrl(attachment.id, inline)}
                      target={inline ? '_blank' : undefined}
                      rel="noopener"
                      download={inline ? undefined : attachment.originalName}
                      className="block truncate text-sm font-medium text-forest-950 hover:text-emerald-700"
                    >
                      {attachment.originalName}
                    </a>
                    <p className="truncate text-xs text-forest-600">
                      <span className="font-mono">{formatFileSize(attachment.sizeBytes)}</span>
                      {' · '}
                      {attachment.uploadedBy?.name ?? 'Usuário removido'}
                      {' · '}
                      <span className="font-mono">{formatDateTime(attachment.createdAt)}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {inline && (
                      <a
                        href={downloadUrl(attachment.id, true)}
                        target="_blank"
                        rel="noopener"
                        aria-label={`Abrir ${attachment.originalName}`}
                        title="Abrir"
                        className="hidden size-9 items-center justify-center rounded-xl text-forest-500 transition-colors hover:bg-forest-100 hover:text-forest-950 sm:flex"
                      >
                        <Icon name="lucide:external-link" size={18} />
                      </a>
                    )}
                    <a
                      href={downloadUrl(attachment.id)}
                      download={attachment.originalName}
                      aria-label={`Baixar ${attachment.originalName}`}
                      title="Baixar"
                      className="flex size-9 items-center justify-center rounded-xl text-forest-500 transition-colors hover:bg-forest-100 hover:text-forest-950"
                    >
                      <Icon name="lucide:download" size={18} />
                    </a>
                    {canDelete(attachment) && (
                      <button
                        type="button"
                        onClick={() => setRemoving(attachment)}
                        aria-label={`Excluir ${attachment.originalName}`}
                        title="Excluir"
                        className="flex size-9 items-center justify-center rounded-xl text-forest-500 transition-colors hover:bg-danger-50 hover:text-danger-700"
                      >
                        <Icon name="lucide:trash-2" size={18} />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {list.data && total > PAGE_SIZE && (
            <div className="mt-4 border-t border-forest-900/5 pt-4">
              <Pagination meta={list.data.meta} onPageChange={setPage} />
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing)}
        loading={remove.isPending}
        tone="danger"
        title="Excluir anexo?"
        description={
          removing && (
            <>
              <span className="font-medium text-forest-950">{removing.originalName}</span> deixa de
              aparecer no registro e não pode mais ser baixado.
            </>
          )
        }
        confirmLabel="Excluir"
      />
    </Card>
  );
}
