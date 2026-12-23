'use client';

// Cartão "Resumo com IA" dos detalhes de cliente, proposta, apólice, sinistro e negociação (PRD,
// jornada J8). O pedido é assíncrono: o botão fica em loading só durante o POST, a tela segue
// livre e o usuário é avisado pela notificação. Estados: sem resumo, em andamento (com o resumo
// anterior esmaecido, se houver), pronto e falhou.
import type { AiSummaryResponse } from '@brokia/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import {
  isSummaryRunning,
  useAiSummary,
  useRequestAiSummary,
  type AiSummaryResource,
} from '@/hooks/use-ai-summary';
import { usePermissions } from '@/hooks/use-permissions';
import { errorMessage } from '@/lib/api-error';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { MarkdownRenderer } from './markdown-renderer';

export interface AiSummaryCardProps {
  resource: AiSummaryResource;
  id: string;
  /** "do cliente", "da apólice"... */
  subject: string;
  className?: string;
}

function Header({ summary }: { summary: AiSummaryResponse | null | undefined }) {
  const running = isSummaryRunning(summary);
  return (
    <div className="flex items-center gap-3">
      <span className="relative flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-50 text-emerald-700">
        <Icon name="solar:magic-stick-3-linear" size={20} />
        {running && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 size-2.5 animate-pulse rounded-full bg-emerald-500 ring-2 ring-white"
          />
        )}
      </span>
      <div className="flex min-w-0 flex-col">
        <h2 className="font-display text-xl font-normal tracking-tight text-forest-950">
          Resumo com IA
        </h2>
        {summary?.status === 'COMPLETED' && summary.generatedAt && (
          <p className="text-xs text-forest-600">
            Gerado em <span className="font-mono">{formatDateTime(summary.generatedAt)}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function RunningNotice() {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-tile border border-emerald-500/20 bg-emerald-50/60 p-4"
    >
      <Icon
        name="lucide:loader-circle"
        size={18}
        className="mt-0.5 shrink-0 animate-spin text-emerald-600"
      />
      <div className="flex flex-col gap-0.5 text-sm">
        <span className="font-medium text-forest-950">Gerando o resumo…</span>
        <span className="text-forest-700">
          Pode continuar usando o sistema: você recebe uma notificação quando ficar pronto.
        </span>
      </div>
    </div>
  );
}

function FailedNotice({ message }: { message: string | null }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-tile border border-danger-200 bg-danger-50 p-4"
    >
      <Icon name="lucide:circle-alert" size={18} className="mt-0.5 shrink-0 text-danger-700" />
      <div className="flex flex-col gap-0.5 text-sm">
        <span className="font-medium text-danger-700">Não foi possível gerar o resumo</span>
        <span className="text-danger-700">{message ?? 'Tente novamente em alguns minutos.'}</span>
      </div>
    </div>
  );
}

export function AiSummaryCard({ resource, id, subject, className }: AiSummaryCardProps) {
  const { can } = usePermissions();
  const query = useAiSummary(resource, id);
  const request = useRequestAiSummary(resource, id);
  const summary = query.data;
  const canRequest = can('ai', 'summary');
  const running = isSummaryRunning(summary);

  // Sem permissão e sem resumo: nada a mostrar.
  if (!canRequest && !summary?.content) return null;

  const onRequest = () =>
    request.mutate(undefined, {
      onSuccess: () =>
        toast.info({
          title: 'Resumo solicitado',
          description: 'Avisaremos quando ficar pronto. Você pode continuar navegando.',
        }),
      onError: (error) => toast.error(errorMessage(error)),
    });

  const action =
    canRequest && !running ? (
      <Button
        variant={summary?.content ? 'ghost' : 'dark'}
        size="sm"
        icon={summary?.content ? 'lucide:refresh-cw' : 'solar:magic-stick-3-linear'}
        loading={request.isPending}
        onClick={onRequest}
      >
        {summary?.status === 'FAILED'
          ? 'Tentar novamente'
          : summary?.content
            ? 'Gerar novamente'
            : 'Resumir com IA'}
      </Button>
    ) : null;

  return (
    <Card className={cn('flex flex-col gap-5', className)} aria-busy={running || undefined}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Header summary={summary} />
        {action}
      </div>

      {query.isPending ? (
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-3.5 w-11/12" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-2/3" />
        </div>
      ) : (
        <>
          {running && <RunningNotice />}
          {summary?.status === 'FAILED' && <FailedNotice message={summary.error} />}
          {summary?.content ? (
            <div className={cn('transition-opacity', running && 'opacity-50')}>
              {summary.status !== 'COMPLETED' && (
                <p className="mb-2 text-[10px] font-semibold tracking-widest text-forest-500 uppercase">
                  Resumo anterior
                  {summary.generatedAt && ` · ${formatDateTime(summary.generatedAt)}`}
                </p>
              )}
              <MarkdownRenderer content={summary.content} />
            </div>
          ) : (
            !running &&
            summary?.status !== 'FAILED' && (
              <p className="text-sm leading-relaxed text-forest-600">
                Gere um resumo executivo {subject} com situação atual, pontos de atenção e próximos
                passos, a partir dos dados e registros relacionados.
              </p>
            )
          )}
          <p className="flex items-center gap-1.5 text-[11px] text-forest-500">
            <Icon name="lucide:info" size={12} />
            Gerado por IA a partir dos dados do sistema. Confira as informações antes de decidir.
          </p>
        </>
      )}
    </Card>
  );
}
