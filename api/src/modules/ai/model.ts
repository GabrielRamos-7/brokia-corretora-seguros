// Modelo de linguagem dos resumos e do chat (PRD, seção 11.1): Gemini via LangChain, temperatura
// baixa e poucas novas tentativas. Sem a chave configurada, a criação falha com erro claro (o
// resumo vira FAILED e o chat responde com o evento `error`).
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { env } from '../../core/config/env.js';

export class AiNotConfiguredError extends Error {
  constructor() {
    super('GOOGLE_API_KEY is not configured.');
    this.name = 'AiNotConfiguredError';
  }
}

export function createChatModel(opts: { maxOutputTokens: number; streaming?: boolean }) {
  if (!env.GOOGLE_API_KEY) throw new AiNotConfiguredError();
  return new ChatGoogleGenerativeAI({
    model: env.AI_MODEL,
    apiKey: env.GOOGLE_API_KEY,
    temperature: 0.2,
    maxOutputTokens: opts.maxOutputTokens,
    streaming: opts.streaming ?? false,
    maxRetries: 2,
  });
}
