'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { Input, type InputProps } from '@/components/ui/input';

/** Campo de senha com botão mostrar/ocultar. */
export function PasswordInput(props: Omit<InputProps, 'type' | 'trailing'>) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      type={visible ? 'text' : 'password'}
      icon="lucide:lock"
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          aria-pressed={visible}
          className="flex size-9 items-center justify-center rounded-lg text-forest-500 transition-colors hover:bg-forest-50 hover:text-forest-900"
        >
          <Icon name={visible ? 'lucide:eye-off' : 'lucide:eye'} size={18} />
        </button>
      }
      {...props}
    />
  );
}

/**
 * Indicador do tamanho da senha (só exibição; a regra de 10 a 128 caracteres é da API).
 * Quatro traços que acendem conforme o comprimento e a variedade de caracteres.
 */
export function PasswordMeter({ value }: { value: string }) {
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(value)).length;
  const score = value.length === 0 ? 0 : value.length < 10 ? 1 : Math.min(4, 1 + variety);
  const labels = ['', 'Curta demais', 'Razoável', 'Boa', 'Forte'];
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1.5" aria-hidden>
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={
              'h-1 flex-1 rounded-full transition-colors duration-300 ' +
              (score >= step
                ? score === 1
                  ? 'bg-warning-600'
                  : 'bg-emerald-500'
                : 'bg-forest-100')
            }
          />
        ))}
      </div>
      <span className="w-24 text-right text-xs text-forest-600">{labels[score]}</span>
    </div>
  );
}
