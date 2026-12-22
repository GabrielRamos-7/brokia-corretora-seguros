'use client';

// Primeiro passo de endosso e sinistro abertos pelo menu (sem `?policyId=`): escolher a apólice.
// A escolha vai para a URL, e a tela segue como se tivesse vindo do detalhe da apólice.
import { usePathname, useRouter } from 'next/navigation';
import type { PolicyStatus } from '@brokia/shared';
import { AsyncSelect } from '@/components/forms/async-select';
import { loadPolicies } from '@/components/domain/option-loaders';
import { Card, CardHeader } from '@/components/ui/card';
import { Field } from '@/components/ui/field';

export function PolicyStep({
  description,
  statuses,
  unavailable,
}: {
  description: string;
  /** Status aceitos; os demais aparecem indisponíveis. */
  statuses?: readonly PolicyStatus[];
  unavailable?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Card className="max-w-2xl">
      <CardHeader title="Apólice" description={description} />
      <Field label="Apólice" hint="Busque pelo número da apólice, pelo cliente ou pelo documento.">
        <AsyncSelect
          value={null}
          onChange={(option) => {
            if (option) router.replace(`${pathname}?policyId=${option.value}`);
          }}
          loadOptions={loadPolicies(statuses, unavailable)}
          queryKey={['policies', 'select', statuses?.join(',') ?? 'all']}
          placeholder="Selecione a apólice"
          searchPlaceholder="Número da apólice ou cliente"
          emptyText="Nenhuma apólice encontrada na sua carteira."
          clearable={false}
        />
      </Field>
    </Card>
  );
}
