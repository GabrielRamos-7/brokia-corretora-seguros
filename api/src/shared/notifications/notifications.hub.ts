// Hub de notificações em tempo real (PRD, seção 8.19): UMA assinatura Redis por instância da API,
// que entrega cada mensagem às conexões SSE do mesmo usuário E da mesma corretora ativa.
import type { Redis } from 'ioredis';
import type { NotificationResponse } from '@brokia/shared';
import { createLogger } from '../../core/logger.js';
import { createRedisConnection } from '../redis/redis.js';
import { NOTIFICATIONS_CHANNEL, type NotificationEvent } from './notifications.publisher.js';

type Listener = (notification: NotificationResponse) => void;

const log = createLogger('api').child({ component: 'notifications-hub' });

const keyOf = (brokerageId: string, userId: string) => `${brokerageId}:${userId}`;

function parseEvent(message: string): NotificationEvent | null {
  try {
    const value = JSON.parse(message) as Partial<NotificationEvent>;
    if (
      typeof value.brokerageId === 'string' &&
      typeof value.userId === 'string' &&
      value.notification &&
      typeof value.notification === 'object'
    ) {
      return value as NotificationEvent;
    }
  } catch {
    // mensagem inválida: descartada abaixo
  }
  return null;
}

class NotificationsHub {
  private subscriber: Redis | undefined;
  private ready: Promise<unknown> | undefined;
  private readonly listeners = new Map<string, Set<Listener>>();

  /** Assina o canal na primeira conexão SSE da instância. */
  private ensureSubscribed(): Promise<unknown> {
    if (this.ready) return this.ready;
    const subscriber = createRedisConnection('sub');
    subscriber.on('error', (error) => log.error({ err: error }, 'erro na assinatura Redis'));
    subscriber.on('message', (channel, message) => {
      if (channel === NOTIFICATIONS_CHANNEL) this.dispatch(message);
    });
    this.subscriber = subscriber;
    this.ready = subscriber.subscribe(NOTIFICATIONS_CHANNEL).catch((error: unknown) => {
      log.error({ err: error }, 'falha ao assinar o canal de notificações');
      this.ready = undefined;
      this.subscriber = undefined;
      subscriber.disconnect();
      throw error;
    });
    return this.ready;
  }

  private dispatch(message: string): void {
    const event = parseEvent(message);
    if (!event) {
      log.warn('mensagem de notificação inválida descartada');
      return;
    }
    const targets = this.listeners.get(keyOf(event.brokerageId, event.userId));
    if (!targets) return;
    for (const listener of targets) {
      try {
        listener(event.notification);
      } catch (error) {
        log.error({ err: error }, 'falha ao entregar notificação');
      }
    }
  }

  /** Registra uma conexão. Retorna a função que remove o registro. */
  async subscribe(brokerageId: string, userId: string, listener: Listener): Promise<() => void> {
    await this.ensureSubscribed();
    const key = keyOf(brokerageId, userId);
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    set.add(listener);
    return () => {
      const current = this.listeners.get(key);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) this.listeners.delete(key);
    };
  }

  connectionCount(): number {
    let total = 0;
    for (const set of this.listeners.values()) total += set.size;
    return total;
  }

  /** Encerramento: a conexão é fechada junto com as demais em closeRedisConnections(). */
  reset(): void {
    this.listeners.clear();
    this.subscriber = undefined;
    this.ready = undefined;
  }
}

export const notificationsHub = new NotificationsHub();
