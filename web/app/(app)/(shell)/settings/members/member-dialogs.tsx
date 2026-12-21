'use client';

// Diálogos de membros e convites (PRD, seção 8.2): alterar papel, convidar, transferir a
// titularidade e remover. Papel Agente ou Produtor pede o cadastro da carteira; quem pode atribuir
// qual papel é decidido pela API (403 vira aviso).
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import {
  createInvitationBodySchema,
  PARTNER_KIND_LABELS,
  ROLE_LABELS,
  updateMemberBodySchema,
  type AssignableRole,
  type CreateInvitationBody,
  type InvitationResponse,
  type MemberResponse,
  type PartnerResponse,
  type UpdateMemberBody,
} from '@brokia/shared';
import { AsyncSelect } from '@/components/forms/async-select';
import { loadPartners, partnerOption } from '@/components/domain/option-loaders';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { useResourceDetail, useResourceMutation } from '@/hooks/use-resource';
import { errorMessage } from '@/lib/api-error';
import { handleFormError, type FieldErrorRule } from '@/lib/form-errors';
import { blankToUndefined, formResolver } from '@/lib/form-resolver';
import { ASSIGNABLE_ROLE_OPTIONS } from '@/lib/options';
import { queryKeys, RESOURCES } from '@/lib/query-client';
import { useQueryClient } from '@tanstack/react-query';

/** Campos do convite; a alteração de papel usa os mesmos, sem o e-mail. */
type MemberFormValues = {
  email: string;
  role: AssignableRole | '';
  partnerId: string;
};

const ROLE_HINTS: Record<AssignableRole, string> = {
  admin: 'Gerencia a corretora inteira, inclusive membros e convites.',
  manager: 'Opera e acompanha tudo, sem gerenciar membros.',
  staff: 'Atende clientes, propostas e apólices.',
  agent: 'Vê só a própria carteira e a dos seus produtores.',
  producer: 'Vê só a própria carteira.',
};

/** Papel Agente/Produtor → tipo de cadastro da carteira. */
function portfolioKind(role: MemberFormValues['role']) {
  if (role === 'agent') return 'AGENT' as const;
  if (role === 'producer') return 'PRODUCER' as const;
  return null;
}

/** Mensagens da API (já em pt-BR) que pertencem ao campo do cadastro vinculado. */
const PARTNER_RULES: FieldErrorRule[] = [
  { status: 409, match: /cadastro já está vinculado/i, field: 'partnerId' },
  { status: 422, match: /agente|produtor|carteira/i, field: 'partnerId' },
];

/** O PATCH do membro não aceita e-mail (schema estrito). */
const cleanRole = (values: MemberFormValues) =>
  blankToUndefined({ role: values.role, partnerId: values.partnerId }, ['role', 'partnerId']);

/** Papel + cadastro da carteira (quando o papel é Agente ou Produtor). */
function RoleFields<TOutput>({
  control,
  errors,
  userId,
  currentPartner,
}: {
  control: Control<MemberFormValues, unknown, TOutput>;
  errors: { role?: string; partnerId?: string };
  /** Membro que recebe o papel: o cadastro já ligado a ele continua disponível. */
  userId?: string;
  currentPartner?: PartnerResponse;
}) {
  const role = useWatch({ control, name: 'role' });
  const kind = portfolioKind(role);
  return (
    <>
      <Field
        label="Papel"
        hint={role ? ROLE_HINTS[role] : 'Define o que a pessoa vê e faz na corretora.'}
        error={errors.role}
      >
        <Controller
          control={control}
          name="role"
          render={({ field }) => (
            <Select
              options={ASSIGNABLE_ROLE_OPTIONS}
              placeholder="Selecione o papel"
              value={field.value}
              onChange={(event) => field.onChange(event.target.value)}
              onBlur={field.onBlur}
              name={field.name}
            />
          )}
        />
      </Field>
      {kind && (
        <Field
          label={`Cadastro de ${PARTNER_KIND_LABELS[kind].toLowerCase()}`}
          hint="A carteira que o login passa a ver. Cadastre antes em Cadastros, se ainda não existir."
          error={errors.partnerId}
        >
          <Controller
            control={control}
            name="partnerId"
            render={({ field }) => (
              <AsyncSelect
                // Trocar o tipo reinicia a busca e a opção escolhida.
                key={kind}
                value={field.value || null}
                selected={
                  currentPartner && currentPartner.id === field.value
                    ? partnerOption(currentPartner)
                    : undefined
                }
                onChange={(option) => field.onChange(option?.value ?? '')}
                onBlur={field.onBlur}
                loadOptions={loadPartners(kind, { withoutUser: true, exceptUserId: userId })}
                queryKey={['partners', 'select', kind, 'login', userId ?? '']}
                placeholder={`Selecione o ${PARTNER_KIND_LABELS[kind].toLowerCase()}`}
                searchPlaceholder="Buscar por nome ou documento"
                emptyText={`Nenhum ${PARTNER_KIND_LABELS[kind].toLowerCase()} ativo encontrado.`}
                invalid={!!errors.partnerId}
              />
            )}
          />
        </Field>
      )}
    </>
  );
}

export function RoleDialog({
  member,
  onClose,
}: {
  member: MemberResponse | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={!!member}
      onClose={onClose}
      title="Alterar papel"
      description={member ? `${member.name} · ${member.email}` : undefined}
    >
      {member && <RoleForm key={member.id} member={member} onClose={onClose} />}
    </Dialog>
  );
}

function RoleForm({ member, onClose }: { member: MemberResponse; onClose: () => void }) {
  const queryClient = useQueryClient();
  const partner = useResourceDetail<PartnerResponse>(RESOURCES.partners, member.partnerId);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<MemberFormValues, unknown, UpdateMemberBody>({
    resolver: formResolver<MemberFormValues, UpdateMemberBody>(updateMemberBodySchema, cleanRole),
    defaultValues: {
      email: member.email,
      role: member.role === 'owner' ? '' : member.role,
      partnerId: member.partnerId ?? '',
    },
  });

  const mutation = useResourceMutation<MemberResponse, UpdateMemberBody>(
    RESOURCES.members,
    (body) => ({ path: `/members/${member.id}`, method: 'PATCH', body }),
    {
      alsoInvalidate: [RESOURCES.partners],
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: queryKeys.me });
        toast.success('Papel atualizado.');
        onClose();
      },
      onError: (error) => handleFormError(error, setError, ['role', 'partnerId'], PARTNER_RULES),
    },
  );

  return (
    <form
      onSubmit={handleSubmit((body) => mutation.mutate(body))}
      noValidate
      className="flex flex-col gap-5"
    >
      <RoleFields
        control={control}
        errors={{ role: errors.role?.message, partnerId: errors.partnerId?.message }}
        userId={member.userId}
        currentPartner={partner.data}
      />
      <div className="mt-3 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="dark"
          icon="lucide:check"
          loading={mutation.isPending}
          disabled={!isDirty}
        >
          Salvar papel
        </Button>
      </div>
    </form>
  );
}

const INVITE_RULES: FieldErrorRule[] = [
  { status: 409, match: /e-mail/i, field: 'email' },
  ...PARTNER_RULES,
];

export function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Convidar membro"
      description="A pessoa recebe um e-mail com o link de acesso, válido por 7 dias. Quem ainda não tem conta cria a senha ao aceitar."
    >
      {open && <InviteForm onClose={onClose} />}
    </Dialog>
  );
}

function InviteForm({ onClose }: { onClose: () => void }) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<MemberFormValues, unknown, CreateInvitationBody>({
    resolver: formResolver<MemberFormValues, CreateInvitationBody>(
      createInvitationBodySchema,
      (values) => blankToUndefined(values, ['role', 'partnerId']),
    ),
    defaultValues: { email: '', role: '', partnerId: '' },
  });

  const mutation = useResourceMutation<InvitationResponse, CreateInvitationBody>(
    RESOURCES.invitations,
    (body) => ({ path: '/invitations', method: 'POST', body }),
    {
      onSuccess: (invitation) => {
        toast.success(`Convite enviado para ${invitation.email}.`);
        onClose();
      },
      onError: (error) =>
        handleFormError(error, setError, ['email', 'role', 'partnerId'], INVITE_RULES),
    },
  );

  return (
    <form
      onSubmit={handleSubmit((body) => mutation.mutate(body))}
      noValidate
      className="flex flex-col gap-5"
    >
      <Field label="E-mail" error={errors.email?.message}>
        <Input
          type="email"
          icon="lucide:mail"
          autoComplete="off"
          placeholder="nome@empresa.com.br"
          {...register('email')}
        />
      </Field>
      <RoleFields
        control={control}
        errors={{ role: errors.role?.message, partnerId: errors.partnerId?.message }}
      />
      <div className="mt-3 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
          Cancelar
        </Button>
        <Button type="submit" variant="dark" icon="lucide:send" loading={mutation.isPending}>
          Enviar convite
        </Button>
      </div>
    </form>
  );
}

export function TransferOwnershipDialog({
  member,
  onClose,
}: {
  member: MemberResponse | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const mutation = useResourceMutation<unknown, string>(
    RESOURCES.members,
    (memberId) => ({ path: '/members/transfer-ownership', method: 'POST', body: { memberId } }),
    {
      alsoInvalidate: [RESOURCES.partners],
      onSuccess: async () => {
        // O papel de quem transferiu muda: as permissões (GET /me) também.
        await queryClient.invalidateQueries({ queryKey: queryKeys.me });
        toast.success('Titularidade transferida.');
        onClose();
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
  return (
    <ConfirmDialog
      open={!!member}
      onClose={onClose}
      onConfirm={() => member && mutation.mutate(member.id)}
      loading={mutation.isPending}
      title="Transferir a titularidade?"
      description={`${member?.name ?? 'O membro'} passa a ser ${ROLE_LABELS.owner.toLowerCase()} da corretora, e você fica como ${ROLE_LABELS.admin.toLowerCase()}. Um cadastro de carteira ligado a ele perde o vínculo. Só o novo proprietário pode desfazer.`}
      confirmLabel="Transferir"
      tone="danger"
    />
  );
}

export function RemoveMemberDialog({
  member,
  onClose,
}: {
  member: MemberResponse | null;
  onClose: () => void;
}) {
  const mutation = useResourceMutation<unknown, string>(
    RESOURCES.members,
    (memberId) => ({ path: `/members/${memberId}`, method: 'DELETE' }),
    {
      alsoInvalidate: [RESOURCES.partners],
      onSuccess: () => {
        toast.success('Membro removido.');
        onClose();
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
  return (
    <ConfirmDialog
      open={!!member}
      onClose={onClose}
      onConfirm={() => member && mutation.mutate(member.id)}
      loading={mutation.isPending}
      title="Remover membro?"
      description={`${member?.name ?? 'O membro'} perde o acesso à corretora. Os registros que criou continuam, e o cadastro de carteira, se houver, fica sem login.`}
      confirmLabel="Remover"
      tone="danger"
    />
  );
}
