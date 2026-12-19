import { DexieRepository } from './dexieRepository';
import { SqliteIpcRepository } from './sqliteIpcRepository';
import type { RuntimeMode, ZincRepository } from './types';

let singletonRepo: ZincRepository | null = null;

/**
 * Detecta automaticamente se o sistema está rodando no Desktop (Electron)
 * ou no Preview (navegador / AI Studio).
 */
export function detectRuntimeMode(): RuntimeMode {
  if (typeof window !== 'undefined' && window.zincDesktop?.isDesktop) {
    return 'desktop';
  }
  return 'preview';
}

export function getRepository(): ZincRepository {
  if (singletonRepo) return singletonRepo;

  if (typeof window !== 'undefined' && window.zincDesktop?.isDesktop) {
    singletonRepo = new SqliteIpcRepository(window.zincDesktop);
  } else {
    singletonRepo = new DexieRepository();
  }
  return singletonRepo;
}

export * from './types';
export * from './schema';
export * from './migrations';
