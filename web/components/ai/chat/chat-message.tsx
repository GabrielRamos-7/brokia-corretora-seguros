// Mensagens da conversa: usuário à direita (pílula forest-950), assistente à esquerda (painel
// branco com o markdown sanitizado). A resposta em andamento mostra as consultas feitas pela IA
// (indicador de tool) e um cursor piscando enquanto o texto chega.
import type { ReactNode } from 'react';
import type { ChatMessageResponse } from '@brokia/shared';
import { Icon } from '@/components/ui/icon';
import type { ChatTurn } from '@/hooks/use-chat';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { MarkdownRenderer } from '../markdown-renderer';

function AssistantAvatar({ active }: { active?: boolean }) {
  return (
    <span
      aria-hidden
      className="relative mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-50 text-emerald-700"
    >
      <Icon name="solar:magic-stick-3-linear" size={18} />
      {active && (
        <span className="absolute -top-0.5 -right-0.5 size-2.5 animate-pulse rounded-full bg-emerald-500 ring-2 ring-white" />
      )}
    </span>
  );
}

export function UserBubble({ content, time }: { content: string; time?: string }) {
  return (
    <div className="flex justify-end pl-8 sm:pl-16">
      <div className="flex max-w-full flex-col items-end gap-1">
        <div className="rounded-2xl rounded-br-md bg-forest-950 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-white shadow-lg shadow-forest-950/10 wrap-break-word">
          {content}
        </div>
        {time && (
          <time dateTime={time} className="px-1 font-mono text-[10px] text-forest-500">
            {formatDateTime(time)}
          </time>
        )}
      </div>
    </div>
  );
}

function AssistantShell({
  children,
  active,
  footer,
  tone = 'default',
}: {
  children: ReactNode;
  active?: boolean;
  footer?: ReactNode;
  tone?: 'default' | 'muted';
}) {
  return (
    <div className="flex gap-3 pr-0 sm:pr-10">
      <AssistantAvatar active={active} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div
          className={cn(
            'min-w-0 rounded-2xl rounded-tl-md border border-forest-900/5 px-4 py-3.5 shadow-card sm:px-5',
            tone === 'muted' ? 'bg-forest-50/60' : 'bg-white',
          )}
        >
          {children}
        </div>
        {footer}
      </div>
    </div>
  );
}

function ErrorLine({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="mt-3 flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700"
    >
      <Icon name="lucide:circle-alert" size={14} className="mt-px shrink-0" />
      {message}
    </p>
  );
}

export function AssistantMessage({ message }: { message: ChatMessageResponse }) {
  const empty = !message.content.trim();
  return (
    <AssistantShell
      tone={message.status === 'COMPLETE' ? 'default' : 'muted'}
      footer={
        <span className="flex items-center gap-2 px-1 font-mono text-[10px] text-forest-500">
          <time dateTime={message.createdAt}>{formatDateTime(message.createdAt)}</time>
          {message.status === 'INTERRUPTED' && (
            <span className="font-sans font-semibold tracking-wider text-forest-600 uppercase">
              · Resposta interrompida
            </span>
          )}
        </span>
      }
    >
      {empty ? (
        <p className="text-sm text-forest-600 italic">
          {message.status === 'INTERRUPTED' ? 'Interrompida antes do texto.' : 'Sem texto.'}
        </p>
      ) : (
        <MarkdownRenderer content={message.content} />
      )}
      {message.status === 'FAILED' && (
        <ErrorLine message={message.errorMessage ?? 'Não foi possível gerar a resposta.'} />
      )}
    </AssistantShell>
  );
}

/** Consultas feitas no turno: as concluídas com ✓, a atual girando. */
function ToolTrail({ tools, current }: { tools: string[]; current: string | null }) {
  if (tools.length === 0) return null;
  return (
    <ul aria-label="Consultas da IA" className="mb-2 flex flex-wrap gap-1.5">
      {tools.map((label, index) => {
        const running = current !== null && index === tools.length - 1;
        return (
          <li
            key={`${label}-${index}`}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
              running
                ? 'border-emerald-500/30 bg-emerald-50 text-emerald-800'
                : 'border-forest-900/5 bg-forest-50 text-forest-600',
            )}
          >
            <Icon
              name={running ? 'lucide:loader-circle' : 'lucide:check'}
              size={12}
              className={cn(running && 'animate-spin')}
            />
            {label}
          </li>
        );
      })}
    </ul>
  );
}

function Thinking() {
  return (
    <span className="flex items-center gap-2 py-1 text-sm text-forest-600">
      <span aria-hidden className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-1.5 animate-pulse rounded-full bg-emerald-500"
            style={{ animationDelay: `${i * 180}ms` }}
          />
        ))}
      </span>
      Pensando…
    </span>
  );
}

/** Resposta do turno atual, enquanto chega pelo stream. */
export function StreamingAnswer({ turn }: { turn: ChatTurn }) {
  const active = turn.phase === 'sending' || turn.phase === 'streaming';
  return (
    <AssistantShell
      active={active}
      tone={turn.phase === 'failed' ? 'muted' : 'default'}
      footer={
        turn.phase === 'stopping' ? (
          <span className="px-1 text-[10px] font-semibold tracking-wider text-forest-600 uppercase">
            Interrompendo…
          </span>
        ) : null
      }
    >
      <ToolTrail tools={turn.tools} current={turn.tool} />
      {turn.text ? (
        <div className="relative">
          <MarkdownRenderer content={turn.text} />
          {active && (
            <span
              aria-hidden
              className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse rounded-sm bg-emerald-500"
            />
          )}
        </div>
      ) : (
        active && !turn.tool && <Thinking />
      )}
      {turn.phase === 'failed' && turn.error && <ErrorLine message={turn.error} />}
    </AssistantShell>
  );
}
