import type { DomainEventMap } from './types';

export type EventHandler<TPayload> = (payload: TPayload) => void;
export type Unsubscribe = () => void;

export class EventBus<TEvents extends object> {
  private readonly listeners = new Map<keyof TEvents, Set<EventHandler<unknown>>>();

  on<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): Unsubscribe {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set<EventHandler<unknown>>();
      this.listeners.set(event, bucket);
    }

    const typedHandler = handler as EventHandler<unknown>;
    bucket.add(typedHandler);

    return () => {
      this.off(event, handler);
    };
  }

  once<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): Unsubscribe {
    const wrapper: EventHandler<TEvents[K]> = (payload) => {
      this.off(event, wrapper);
      handler(payload);
    };

    return this.on(event, wrapper);
  }

  off<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): void {
    const bucket = this.listeners.get(event);
    if (!bucket) {
      return;
    }

    bucket.delete(handler as EventHandler<unknown>);
    if (bucket.size === 0) {
      this.listeners.delete(event);
    }
  }

  emit<K extends keyof TEvents>(event: K, payload: TEvents[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket || bucket.size === 0) {
      return;
    }

    const snapshot = Array.from(bucket);
    for (const handler of snapshot) {
      handler(payload);
    }
  }

  clear<K extends keyof TEvents>(event?: K): void {
    if (event === undefined) {
      this.listeners.clear();
      return;
    }
    this.listeners.delete(event);
  }

  listenerCount<K extends keyof TEvents>(event: K): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}

export function createEventBus<TEvents extends object>(): EventBus<TEvents> {
  return new EventBus<TEvents>();
}

export function createDomainEventBus(): EventBus<DomainEventMap> {
  return new EventBus<DomainEventMap>();
}
