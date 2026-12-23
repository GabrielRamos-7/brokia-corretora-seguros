'use client';

// Caixa de mensagem do chat: cresce com o texto (até ~6 linhas), Enter envia e Shift+Enter quebra
// a linha, contador de caracteres (limite de 4.000 da API) e botão Parar durante a resposta.
import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { CHAT_MESSAGE_MAX_LENGTH } from '@brokia/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

const MAX_HEIGHT_PX = 176;
const WARN_AT = CHAT_MESSAGE_MAX_LENGTH - 200;

export interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  /** Resposta em andamento: o botão vira "Parar". */
  streaming: boolean;
  /** Sem envio (ex.: criando a conversa ou outro turno em andamento). */
  disabled?: boolean;
  autoFocus?: boolean;
}

export function ChatComposer({
  value,
  onChange,
  onSend,
  onStop,
  streaming,
  disabled,
  autoFocus,
}: ChatComposerProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  const length = value.length;
  const tooLong = length > CHAT_MESSAGE_MAX_LENGTH;
  const canSend = !streaming && !disabled && value.trim().length > 0 && !tooLong;

  // Altura acompanha o conteúdo.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canSend) onSend();
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend();
      }}
      className="flex flex-col gap-2"
    >
      <div
        className={cn(
          'flex items-end gap-2 rounded-2xl border bg-white p-2 pl-4 shadow-card transition-colors focus-within:border-emerald-500/50 focus-within:ring-4 focus-within:ring-emerald-500/10',
          tooLong ? 'border-danger-200' : 'border-forest-900/10',
        )}
      >
        <label htmlFor={`${hintId}-input`} className="sr-only">
          Mensagem para o assistente
        </label>
        <textarea
          id={`${hintId}-input`}
          ref={ref}
          rows={1}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Pergunte sobre clientes, apólices, renovações, parcelas…"
          aria-describedby={hintId}
          aria-invalid={tooLong || undefined}
          className="max-h-44 min-h-10 flex-1 resize-none bg-transparent py-2.5 text-sm leading-relaxed text-forest-950 placeholder:text-forest-500 focus:outline-none"
        />
        {streaming ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            icon="lucide:square"
            onClick={onStop}
            aria-label="Parar a resposta"
            className="border border-forest-900/10"
          />
        ) : (
          <Button
            type="submit"
            variant="dark"
            size="icon"
            icon="lucide:send"
            disabled={!canSend}
            aria-label="Enviar mensagem"
          />
        )}
      </div>
      <div
        id={hintId}
        className="flex items-center justify-between gap-3 px-1 text-[11px] text-forest-500"
      >
        <span className="hidden sm:inline">
          <kbd className="font-mono">Enter</kbd> envia ·{' '}
          <kbd className="font-mono">Shift+Enter</kbd> quebra a linha
        </span>
        <span className="sm:hidden">A IA só consulta o que seu papel pode ver.</span>
        <span
          className={cn(
            'ml-auto font-mono tabular-nums',
            tooLong ? 'font-semibold text-danger-700' : length >= WARN_AT && 'text-warning-800',
          )}
          aria-live={length >= WARN_AT ? 'polite' : undefined}
        >
          {length.toLocaleString('pt-BR')}/{CHAT_MESSAGE_MAX_LENGTH.toLocaleString('pt-BR')}
        </span>
      </div>
    </form>
  );
}
