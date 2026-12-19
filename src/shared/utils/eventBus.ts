/**
 * Barramento de eventos interno do ZiNC.
 * Permite atualizar Painel, selos do menu e alertas automaticamente ao salvar qualquer dado.
 */

export type ZincEventMap = {
  'data:changed': { table: string; action: 'create' | 'update' | 'delete' | 'migration' | 'selftest' };
  'alert:created': { title: string; severity: 'info' | 'warning' | 'error' };
  'toast:show': { message: string; tone?: 'info' | 'success' | 'warning' };
};

type Listener<T> = (payload: T) => void;

class ZincEventBus {
  private listeners = new Map<keyof ZincEventMap, Set<Listener<unknown>>>();

  on<K extends keyof ZincEventMap>(event: K, listener: Listener<ZincEventMap[K]>): () => void {
    const current = this.listeners.get(event) ?? new Set<Listener<unknown>>();
    current.add(listener as Listener<unknown>);
    this.listeners.set(event, current);
    return () => {
      current.delete(listener as Listener<unknown>);
    };
  }

  emit<K extends keyof ZincEventMap>(event: K, payload: ZincEventMap[K]): void {
    const current = this.listeners.get(event);
    if (!current) return;
    current.forEach((listener) => {
      listener(payload);
    });
  }
}

export const eventBus = new ZincEventBus();
