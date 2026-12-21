// Tradução dos códigos de erro do Better Auth (PRD, seção 5.5). A API responde em inglês em
// /api/auth/*; a interface mostra a mensagem pt-BR deste dicionário, escolhida pelo `code`, e
// também cobre o erro que nasce no cliente (ex.: rede).
import { GENERIC_ERROR_MESSAGE, NETWORK_ERROR_MESSAGE } from './api-error';

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'E-mail ou senha inválidos.',
  EMAIL_NOT_VERIFIED:
    'Confirme seu e-mail antes de entrar. Enviamos um novo link para a sua caixa de entrada.',
  USER_ALREADY_EXISTS: 'Já existe uma conta com este e-mail.',
  INVALID_TOKEN: 'Link inválido ou expirado. Solicite um novo.',
  TOKEN_EXPIRED: 'Link expirado. Solicite um novo.',
  PASSWORD_TOO_SHORT: 'A senha deve ter no mínimo 10 caracteres.',
  PASSWORD_TOO_LONG: 'A senha deve ter no máximo 128 caracteres.',
  SESSION_EXPIRED: 'Sessão expirada. Faça login novamente.',
  INVALID_PASSWORD: 'Senha atual incorreta.',
  BANNED_USER: 'Usuário bloqueado. Contate o suporte.',
  RATE_LIMITED: 'Muitas tentativas. Aguarde um instante e tente novamente.',
  USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION: 'Você não faz parte desta corretora.',
};

export interface AuthErrorLike {
  code?: string;
  message?: string;
  status?: number;
}

/** Mensagem pt-BR para um erro do Better Auth (código conhecido → dicionário). */
export function authErrorMessage(error: AuthErrorLike | null | undefined): string {
  if (!error) return GENERIC_ERROR_MESSAGE;
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code]!;
  if (error.status === 429) return MESSAGES.RATE_LIMITED!;
  if (error.status === 0) return NETWORK_ERROR_MESSAGE;
  return GENERIC_ERROR_MESSAGE;
}
