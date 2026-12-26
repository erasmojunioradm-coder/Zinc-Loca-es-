import { DexieRepository } from './dexieRepository';
import { SqliteIpcRepository } from './sqliteIpcRepository';
import type { RuntimeMode, AppRepository } from './types';

let singletonRepo: AppRepository | null = null;

/**
 * Detecta automaticamente se o sistema está rodando no Desktop (Electron)
 * ou no Preview (navegador / AI Studio).
 */
export function detectRuntimeMode(): RuntimeMode {
  if (typeof window !== 'undefined' && window.ldDesktop?.isDesktop) {
    return 'desktop';
  }
  return 'preview';
}

export function getRepository(): AppRepository {
  if (singletonRepo) return singletonRepo;

  if (typeof window !== 'undefined' && window.ldDesktop?.isDesktop) {
    singletonRepo = new SqliteIpcRepository(window.ldDesktop);
  } else {
    singletonRepo = new DexieRepository();
  }
  return singletonRepo;
}

export * from './types';
export * from './schema';
export * from './migrations';
