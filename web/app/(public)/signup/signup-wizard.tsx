'use client';

// Cadastro em 3 passos (PRD, seções 8.1, 12.3 e jornada J1): (1) dados do usuário, (2) dados da
// corretora, (3) plano + termos → POST /api/v1/onboarding/signup. O formato é validado com o
// schema de packages/shared; as regras (CNPJ ou e-mail já usados, plano) são da API, e os erros
// 400/409/422 voltam para o campo e o passo de origem.
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch, type FieldPath } from 'react-hook-form';
import { z } from 'zod';
import { PLANS, UF_CODES, signupBodySchema, type PlanResponse } from '@brokia/shared';
import { Callout } from '@/components/layout/auth-shell';
import { DocumentInput } from '@/components/forms/document-input';
import { PasswordInput, PasswordMeter } from '@/components/forms/password-input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api-client';
import { ApiError, errorMessage } from '@/lib/api-error';
import { cn } from '@/lib/cn';
import { formatDocument } from '@/lib/format';
import { queryKeys } from '@/lib/query-client';
import { SIGNUP_EMAIL_KEY } from '@/lib/storage-keys';

const formSchema = signupBodySchema
  .extend({ confirmPassword: z.string().min(1) })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não conferem.',
  });

type FormInput = z.input<typeof formSchema>;
type FormOutput = z.output<typeof formSchema>;
type FieldName = FieldPath<FormInput>;

const STEPS: Array<{ title: string; fields: FieldName[] }> = [
  { title: 'Seus dados', fields: ['name', 'email', 'password', 'confirmPassword'] },
  {
    title: 'Corretora',
    fields: [
      'brokerage.cnpj',
      'brokerage.legalName',
      'brokerage.tradeName',
      'brokerage.susepCode',
      'brokerage.email',
      'brokerage.phone',
      'brokerage.zipCode',
      'brokerage.street',
      'brokerage.number',
      'brokerage.complement',
      'brokerage.district',
      'brokerage.city',
      'brokerage.state',
    ],
  },
  { title: 'Plano', fields: ['plan', 'acceptTerms'] },
];

const ALL_FIELDS = STEPS.flatMap((s) => s.fields) as string[];

function Stepper({ step, onGo }: { step: number; onGo: (index: number) => void }) {
  return (
    <ol className="mb-8 grid grid-cols-3 gap-2" aria-label="Etapas do cadastro">
      {STEPS.map((s, index) => {
        const done = index < step;
        const current = index === step;
        return (
          <li key={s.title}>
            <button
              type="button"
              disabled={!done}
              onClick={() => onGo(index)}
              aria-current={current ? 'step' : undefined}
              className="group flex w-full flex-col gap-2.5 text-left disabled:cursor-default"
            >
              <span
                className={cn(
                  'h-1 w-full rounded-full transition-colors duration-500',
                  done || current ? 'bg-emerald-500' : 'bg-forest-100',
                )}
              />
              <span className="flex items-center gap-2">
                {done && (
                  <span className="flex size-5 items-center justify-center rounded-full bg-emerald-500 text-emerald-950">
                    <Icon name="lucide:check" size={12} />
                  </span>
                )}
                <span
                  className={cn(
                    'truncate text-xs font-medium tracking-wide uppercase sm:text-sm sm:normal-case sm:tracking-normal',
                    current ? 'text-forest-950' : 'text-forest-600',
                    done && 'group-hover:text-emerald-700',
                  )}
                >
                  {s.title}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function PlanCard({
  plan,
  selected,
  onSelect,
}: {
  plan: PlanResponse;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <label
      className={cn(
        'relative flex flex-col gap-4 rounded-tile border p-5 transition-all duration-300',
        plan.enabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-60',
        selected
          ? 'border-emerald-500/40 bg-emerald-50/50 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500/30'
          : 'border-forest-900/10 bg-white',
        plan.enabled && !selected && 'hover:-translate-y-1 hover:border-emerald-500/30',
      )}
    >
      <input
        type="radio"
        name="plan"
        value={plan.code}
        checked={selected}
        disabled={!plan.enabled}
        onChange={onSelect}
        className="sr-only"
      />
      <div className="flex items-start justify-between gap-2">
        <span
          className={cn(
            'flex size-10 items-center justify-center rounded-xl border',
            selected
              ? 'border-emerald-500/30 bg-emerald-500 text-emerald-950'
              : 'border-forest-900/5 bg-forest-50 text-forest-700',
          )}
        >
          <Icon
            name={
              plan.code === 'FREE'
                ? 'solar:user-linear'
                : plan.code === 'PRO'
                  ? 'solar:crown-star-linear'
                  : 'solar:buildings-2-linear'
            }
            size={22}
          />
        </span>
        {plan.badge ? (
          <Badge tone="forest">{plan.badge}</Badge>
        ) : (
          selected && <Badge tone="emerald">Selecionado</Badge>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <span className="font-display text-xl tracking-tight text-forest-950">{plan.name}</span>
        <span className="font-display text-3xl font-light tracking-tighter text-forest-950">
          {plan.priceLabel}
        </span>
      </div>
      <ul className="flex flex-col gap-2 border-t border-forest-900/5 pt-4">
        {plan.highlights.map((item) => (
          <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-forest-700">
            <Icon
              name="solar:check-circle-linear"
              size={16}
              className="mt-px shrink-0 text-emerald-600"
            />
            {item}
          </li>
        ))}
      </ul>
    </label>
  );
}

export function SignupWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const plans = useQuery({
    queryKey: queryKeys.plans,
    queryFn: () => api<PlanResponse[]>('/plans'),
    placeholderData: PLANS as PlanResponse[],
    staleTime: 60 * 60 * 1000,
  });

  const form = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(formSchema),
    mode: 'onTouched',
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      brokerage: {
        cnpj: '',
        legalName: '',
        tradeName: '',
        susepCode: '',
        email: '',
        phone: '',
        zipCode: '',
        street: '',
        number: '',
        complement: '',
        district: '',
        city: '',
        state: '',
      },
      plan: 'FREE',
      acceptTerms: false as unknown as true,
    },
  });
  const {
    register,
    control,
    handleSubmit,
    trigger,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = form;
  const password = useWatch({ control, name: 'password' }) ?? '';
  const selectedPlan = useWatch({ control, name: 'plan' });

  const goTo = (index: number) => {
    setFormError(null);
    setStep(index);
    // Leva o foco ao topo do cartão (leitor de tela e celular).
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  };

  const next = async () => {
    const valid = await trigger(STEPS[step]!.fields, { shouldFocus: true });
    if (valid) goTo(step + 1);
  };

  /** Passo que contém o campo (para levar o usuário até o erro). */
  const stepOf = (path: string) => STEPS.findIndex((s) => (s.fields as string[]).includes(path));

  const handleApiError = (error: unknown) => {
    if (!(error instanceof ApiError)) {
      setFormError(errorMessage(error));
      return;
    }
    const marks: Array<{ path: FieldName; message: string }> = [];
    for (const issue of error.fieldIssues) {
      if (ALL_FIELDS.includes(issue.path))
        marks.push({ path: issue.path as FieldName, message: issue.message });
    }
    // 409 e 422 não trazem `details`: as mensagens fixas da API (seção 8.1) indicam o campo.
    if (marks.length === 0 && error.status === 409) {
      if (/e-mail/i.test(error.message)) marks.push({ path: 'email', message: error.message });
      else if (/cnpj/i.test(error.message))
        marks.push({ path: 'brokerage.cnpj', message: error.message });
    }
    if (marks.length === 0 && error.status === 422 && /plano/i.test(error.message)) {
      marks.push({ path: 'plan', message: error.message });
    }
    if (marks.length === 0) {
      setFormError(error.message);
      return;
    }
    for (const mark of marks) setError(mark.path, { type: 'server', message: mark.message });
    const target = Math.min(...marks.map((m) => stepOf(m.path)).filter((i) => i >= 0));
    goTo(Number.isFinite(target) ? target : step);
  };

  const onSubmit = handleSubmit(
    async (values) => {
      setFormError(null);
      const { confirmPassword, ...body } = values;
      void confirmPassword; // só confere no formulário; não vai para a API
      try {
        await api('/onboarding/signup', { method: 'POST', body });
        sessionStorage.setItem(SIGNUP_EMAIL_KEY, body.email);
        router.push('/signup/success');
      } catch (error) {
        handleApiError(error);
      }
    },
    (fieldErrors) => {
      // Erro de formato num passo anterior (ex.: voltou e apagou um campo): leva até ele.
      const first = Object.keys(fieldErrors)[0];
      const path = first === 'brokerage' ? 'brokerage.cnpj' : first;
      const index = path ? stepOf(path) : -1;
      if (index >= 0 && index !== step) goTo(index);
    },
  );

  const b = errors.brokerage;
  const values = getValues();

  return (
    <form
      noValidate
      onSubmit={(event) => {
        // Enter num passo intermediário avança (validando só o passo), não envia o cadastro.
        if (step < STEPS.length - 1) {
          event.preventDefault();
          void next();
          return;
        }
        void onSubmit(event);
      }}
    >
      <Stepper step={step} onGo={goTo} />

      {formError && (
        <Callout tone="danger" className="mb-6">
          {formError}
        </Callout>
      )}

      {step === 0 && (
        <div key="step-0" className="grid animate-rise gap-5">
          <Field label="Seu nome" error={errors.name?.message}>
            <Input
              icon="lucide:user"
              autoComplete="name"
              placeholder="Nome e sobrenome"
              autoFocus
              {...register('name')}
            />
          </Field>
          <Field
            label="E-mail"
            hint="Será o seu login. Enviaremos um link para confirmar."
            error={errors.email?.message}
          >
            <Input
              type="email"
              icon="lucide:mail"
              autoComplete="email"
              placeholder="voce@corretora.com.br"
              {...register('email')}
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Senha" error={errors.password?.message}>
              <PasswordInput autoComplete="new-password" {...register('password')} />
            </Field>
            <Field label="Confirme a senha" error={errors.confirmPassword?.message}>
              <PasswordInput autoComplete="new-password" {...register('confirmPassword')} />
            </Field>
          </div>
          <PasswordMeter value={password} />
        </div>
      )}

      {step === 1 && (
        <div key="step-1" className="grid animate-rise gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="CNPJ" hint="Aceita o formato alfanumérico." error={b?.cnpj?.message}>
              <Controller
                control={control}
                name="brokerage.cnpj"
                render={({ field }) => (
                  <DocumentInput
                    kind="cnpj"
                    icon="lucide:building-2"
                    value={field.value ?? ''}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    ref={field.ref}
                    autoFocus
                  />
                )}
              />
            </Field>
            <Field label="Código SUSEP" optional error={b?.susepCode?.message}>
              <Input placeholder="Ex.: 202012345" {...register('brokerage.susepCode')} />
            </Field>
          </div>
          <Field label="Razão social" error={b?.legalName?.message}>
            <Input
              placeholder="Como consta no cartão CNPJ"
              autoComplete="organization"
              {...register('brokerage.legalName')}
            />
          </Field>
          <Field
            label="Nome fantasia"
            optional
            hint="É o nome exibido no sistema; sem ele, usamos a razão social."
            error={b?.tradeName?.message}
          >
            <Input {...register('brokerage.tradeName')} />
          </Field>

          {/* Acordeão do DS: grid-rows 0fr → 1fr (500 ms), ícone + / − em disco. */}
          <div className="border-y border-forest-900/10">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className="group flex w-full items-center justify-between gap-4 py-5 text-left"
            >
              <span className="flex flex-col">
                <span className="font-display text-lg tracking-tight text-forest-950 transition-colors group-hover:text-emerald-800">
                  Contato e endereço
                </span>
                <span className="text-xs text-forest-600">
                  Opcional · dá para completar depois nas configurações
                </span>
              </span>
              <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full border border-forest-900/10 text-forest-500 transition-all duration-300 group-hover:border-emerald-500/30 group-hover:bg-emerald-50 group-hover:text-emerald-600">
                <Icon
                  name="lucide:plus"
                  size={20}
                  className={cn(
                    'absolute transition-all duration-300',
                    moreOpen ? 'rotate-90 opacity-0' : 'opacity-100',
                  )}
                />
                <Icon
                  name="lucide:minus"
                  size={20}
                  className={cn(
                    'absolute transition-all duration-300',
                    moreOpen ? 'opacity-100' : 'rotate-90 opacity-0',
                  )}
                />
              </span>
            </button>
            <div
              className={cn(
                'grid transition-all duration-500 ease-accordion',
                moreOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
              )}
            >
              <div className="overflow-hidden" inert={!moreOpen}>
                <div className="grid gap-5 pb-6 sm:grid-cols-2">
                  <Field label="E-mail da corretora" optional error={b?.email?.message}>
                    <Input
                      type="email"
                      placeholder="contato@corretora.com.br"
                      {...register('brokerage.email')}
                    />
                  </Field>
                  <Field label="Telefone" optional error={b?.phone?.message}>
                    <Input
                      type="tel"
                      inputMode="tel"
                      placeholder="(11) 99999-9999"
                      {...register('brokerage.phone')}
                    />
                  </Field>
                  <Field label="CEP" optional error={b?.zipCode?.message}>
                    <Input
                      inputMode="numeric"
                      placeholder="00000-000"
                      autoComplete="postal-code"
                      {...register('brokerage.zipCode')}
                    />
                  </Field>
                  <Field label="Rua" optional error={b?.street?.message}>
                    <Input autoComplete="address-line1" {...register('brokerage.street')} />
                  </Field>
                  <div className="grid grid-cols-2 gap-5">
                    <Field label="Número" optional error={b?.number?.message}>
                      <Input {...register('brokerage.number')} />
                    </Field>
                    <Field label="Complemento" optional error={b?.complement?.message}>
                      <Input {...register('brokerage.complement')} />
                    </Field>
                  </div>
                  <Field label="Bairro" optional error={b?.district?.message}>
                    <Input {...register('brokerage.district')} />
                  </Field>
                  <Field label="Cidade" optional error={b?.city?.message}>
                    <Input autoComplete="address-level2" {...register('brokerage.city')} />
                  </Field>
                  <Field label="UF" optional error={b?.state?.message}>
                    <Select
                      options={[
                        { value: '', label: '—' },
                        ...UF_CODES.map((uf) => ({ value: uf, label: uf })),
                      ]}
                      {...register('brokerage.state')}
                    />
                  </Field>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div key="step-2" className="grid animate-rise gap-6">
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-sm font-medium text-forest-800">Escolha o plano</legend>
            <div className="grid gap-4 md:grid-cols-3">
              {(plans.data ?? []).map((plan) => (
                <PlanCard
                  key={plan.code}
                  plan={plan}
                  selected={selectedPlan === plan.code}
                  onSelect={() => form.setValue('plan', plan.code, { shouldValidate: true })}
                />
              ))}
            </div>
            {errors.plan?.message && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-danger-700">
                <Icon name="lucide:circle-alert" size={14} />
                {errors.plan.message}
              </p>
            )}
          </fieldset>

          <div className="rounded-tile border border-forest-900/5 bg-forest-50 p-5">
            <p className="mb-3 text-xs font-medium tracking-widest text-forest-600 uppercase">
              Resumo
            </p>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {[
                ['Responsável', values.name, 0],
                ['E-mail de acesso', values.email, 0],
                ['Corretora', values.brokerage.tradeName || values.brokerage.legalName, 1],
                ['CNPJ', values.brokerage.cnpj ? formatDocument(values.brokerage.cnpj) : '', 1],
              ].map(([label, value, target]) => (
                <div
                  key={label as string}
                  className="flex min-w-0 items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <dt className="text-xs text-forest-600">{label}</dt>
                    <dd className="truncate font-medium text-forest-950">{value || '—'}</dd>
                  </div>
                  <button
                    type="button"
                    onClick={() => goTo(target as number)}
                    className="shrink-0 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    Editar
                  </button>
                </div>
              ))}
            </dl>
          </div>

          <Checkbox
            label="Li e aceito os termos de uso e a política de privacidade do Brokia."
            error={errors.acceptTerms?.message}
            {...register('acceptTerms')}
          />
        </div>
      )}

      <div className="mt-10 flex flex-col-reverse gap-3 border-t border-forest-900/5 pt-6 sm:flex-row sm:items-center sm:justify-between">
        {step > 0 ? (
          <Button variant="ghost" icon="lucide:arrow-left" onClick={() => goTo(step - 1)}>
            Voltar
          </Button>
        ) : (
          <span className="hidden text-xs text-forest-600 sm:block">Leva menos de 3 minutos.</span>
        )}
        {step < STEPS.length - 1 ? (
          <Button size="lg" iconRight="lucide:arrow-right" onClick={next}>
            Continuar
          </Button>
        ) : (
          <Button type="submit" size="lg" loading={isSubmitting} iconRight="lucide:send">
            Criar minha conta
          </Button>
        )}
      </div>
    </form>
  );
}
