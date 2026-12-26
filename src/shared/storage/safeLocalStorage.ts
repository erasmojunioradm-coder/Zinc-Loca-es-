import { STORAGE_KEYS } from '../../config/storageKeys';
import { isRestoreWriteLocked } from '../../modules/backup/restoreLock';

export interface StorageAlert {
  id: string;
  key: string;
  moduleLabel: string;
  kind: 'save_failed' | 'corrupted';
  message: string;
  timestampIso: string;
}

export type SafeReadResult<T> =
  | { status: 'missing' }
  | { status: 'ok'; value: T; raw: string }
  | { status: 'corrupted'; raw: string };

const STORAGE_MODULE_LABELS: Record<string, string> = {
  [STORAGE_KEYS.acesso]: 'Acesso e Empresa',
  [STORAGE_KEYS.agenda]: 'Agenda',
  [STORAGE_KEYS.alertPrefs]: 'Preferências de Alertas',
  [STORAGE_KEYS.assistente]: 'Assistente Offline',
  [STORAGE_KEYS.backup]: 'Backups e Atualizações',
  [STORAGE_KEYS.calculadora]: 'Calculadora',
  [STORAGE_KEYS.catalogo]: 'Catálogo',
  [STORAGE_KEYS.checklists]: 'Checklists',
  [STORAGE_KEYS.clientes]: 'Clientes',
  [STORAGE_KEYS.compras]: 'Compras',
  [STORAGE_KEYS.contador]: 'Contador',
  [STORAGE_KEYS.contratos]: 'Contratos',
  [STORAGE_KEYS.estoque]: 'Estoque',
  [STORAGE_KEYS.fidelizacao]: 'Fidelização e NPS',
  [STORAGE_KEYS.financeiro]: 'Financeiro',
  [STORAGE_KEYS.financeiroMetas]: 'Metas Financeiras',
  [STORAGE_KEYS.kitsGaleria]: 'Kits e Galeria',
  [STORAGE_KEYS.locacaoAvancada]: 'Locações Avançadas',
  [STORAGE_KEYS.locacoes]: 'Locações',
  [STORAGE_KEYS.logistica]: 'Logística e Rotas',
  [STORAGE_KEYS.operacao]: 'Operação',
  [STORAGE_KEYS.orcamentos]: 'Orçamentos',
  [STORAGE_KEYS.pdv]: 'PDV e Caixa',
  [STORAGE_KEYS.precificacao]: 'Precificação',
  [STORAGE_KEYS.salao2d]: 'Layout do Salão 2D',
  [STORAGE_KEYS.trainingActive]: 'Controle do Modo Treinamento',
  [STORAGE_KEYS.trainingRealSnapshot]: 'Cópia de Segurança Pré-Treinamento',
  [STORAGE_KEYS.vitrine]: 'Vitrine',
  [STORAGE_KEYS.whatsapp]: 'WhatsApp',
};

const MAX_ALERTS = 20;
const corruptedKeys = new Set<string>();
let alerts: StorageAlert[] = [];
const listeners = new Set<() => void>();

// ───────────────────────────────────────────────────────────────────────────
// Runtime de Persistência em Banco (SQLite / Dexie) + Registro de Rehidratação
// ───────────────────────────────────────────────────────────────────────────

type DatabaseWriteHandler = (key: string, serializedJson: string) => Promise<void>;
type StoreRehydrator = () => void;

let databaseRuntimeActive = false;
let databaseWriteHandler: DatabaseWriteHandler | null = null;
const databaseCache = new Map<string, string>();
const rehydrators = new Map<string, StoreRehydrator>();
let pendingWriteChain: Promise<void> = Promise.resolve();

export function registerStoreRehydrator(storageKey: string, fn: StoreRehydrator): void {
  rehydrators.set(storageKey, fn);
}

export function rehydrateAllRegisteredStores(): number {
  let count = 0;
  for (const fn of rehydrators.values()) {
    try {
      fn();
      count += 1;
    } catch {
      // Isola erro de rehidratação de uma store sem travar as demais
    }
  }
  return count;
}

export function isDatabaseRuntimeActive(): boolean {
  return databaseRuntimeActive;
}

export function activateDatabaseRuntime(
  writer: DatabaseWriteHandler,
  initialEntries?: Map<string, string> | Record<string, string>
): void {
  databaseCache.clear();
  if (initialEntries instanceof Map) {
    for (const [k, v] of initialEntries.entries()) {
      databaseCache.set(k, v);
    }
  } else if (initialEntries) {
    for (const [k, v] of Object.entries(initialEntries)) {
      databaseCache.set(k, v);
    }
  }
  databaseWriteHandler = writer;
  databaseRuntimeActive = true;
}

export function deactivateDatabaseRuntimeForTest(): void {
  databaseRuntimeActive = false;
  databaseWriteHandler = null;
  databaseCache.clear();
  pendingWriteChain = Promise.resolve();
}

export function getDatabaseCacheEntry(key: string): string | null {
  return databaseCache.get(key) ?? null;
}

export function setDatabaseCacheEntry(key: string, serializedJson: string): void {
  databaseCache.set(key, serializedJson);
}

export function deleteDatabaseCacheEntry(key: string): void {
  databaseCache.delete(key);
}

export function getDatabaseCacheSnapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of databaseCache.entries()) {
    out[k] = v;
  }
  return out;
}

export function enqueueDatabaseWrite(key: string, serializedJson: string): Promise<void> {
  if (!databaseRuntimeActive || !databaseWriteHandler) {
    return Promise.resolve();
  }
  const writer = databaseWriteHandler;
  const nextTask = pendingWriteChain
    .catch(() => {
      // Não interrompe a fila após erro anterior
    })
    .then(async () => {
      try {
        await writer(key, serializedJson);
        clearSaveErrorForKey(key);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        reportStorageError(
          key,
          `Falha ao gravar "${getStorageModuleLabel(key)}" no banco de dados: ${msg}`
        );
      }
    });
  pendingWriteChain = nextTask;
  return nextTask;
}

export async function flushDatabaseWrites(): Promise<void> {
  await pendingWriteChain;
}

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Evita que erro de um ouvinte impeça os demais
    }
  }
}

export function canUseLocalStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

export function canUseAnyPersistentStorage(): boolean {
  return databaseRuntimeActive || canUseLocalStorage();
}

export function getStorageModuleLabel(key: string): string {
  return STORAGE_MODULE_LABELS[key] ?? key;
}

export function isKeyCorrupted(key: string): boolean {
  return corruptedKeys.has(key);
}

export function getCorruptedKeys(): string[] {
  return Array.from(corruptedKeys);
}

export function getStorageAlerts(): StorageAlert[] {
  return alerts;
}

export function subscribeStorageAlerts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function recordAlert(input: Omit<StorageAlert, 'id' | 'timestampIso'>): void {
  const existingIdx = alerts.findIndex((a) => a.key === input.key && a.kind === input.kind);
  const entry: StorageAlert = {
    ...input,
    id: `${input.kind}:${input.key}`,
    timestampIso: new Date().toISOString(),
  };
  if (existingIdx >= 0) {
    const next = [...alerts];
    next[existingIdx] = entry;
    alerts = next;
  } else {
    alerts = [entry, ...alerts].slice(0, MAX_ALERTS);
  }
  notifyListeners();
}

export function reportStorageError(key: string, message: string): void {
  recordAlert({
    key,
    moduleLabel: getStorageModuleLabel(key),
    kind: 'save_failed',
    message,
  });
}

export function dismissStorageAlert(id: string): void {
  const target = alerts.find((a) => a.id === id);
  if (!target || target.kind === 'corrupted') return;
  alerts = alerts.filter((a) => a.id !== id);
  notifyListeners();
}

export function clearCorruptedKeyFlag(key: string): void {
  if (!corruptedKeys.delete(key)) return;
  alerts = alerts.filter((a) => !(a.key === key && a.kind === 'corrupted'));
  notifyListeners();
}

export function clearSaveErrorForKey(key: string): void {
  const prevLen = alerts.length;
  alerts = alerts.filter((a) => !(a.key === key && a.kind === 'save_failed'));
  if (alerts.length !== prevLen) {
    notifyListeners();
  }
}

export function resetStorageAlertsForTest(): void {
  corruptedKeys.clear();
  alerts = [];
  notifyListeners();
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && /quota|exceeded|full|espaço/i.test(e.message))
  );
}

export function markKeyCorrupted(key: string, detail?: string): void {
  const label = getStorageModuleLabel(key);
  corruptedKeys.add(key);
  recordAlert({
    key,
    moduleLabel: label,
    kind: 'corrupted',
    message:
      detail ??
      `Os dados salvos de "${label}" (${key}) estão corrompidos. O conteúdo original foi preservado sem sobrescrever e não carregamos dados de demonstração. Restaure um backup válido.`,
  });
}

export function safeReadJson<T>(
  key: string,
  validator?: (val: unknown) => val is T
): SafeReadResult<T> {
  let raw: string | null = null;
  if (databaseRuntimeActive) {
    raw = databaseCache.get(key) ?? null;
  } else {
    if (!canUseLocalStorage()) {
      return { status: 'missing' };
    }
    try {
      raw = globalThis.localStorage.getItem(key);
    } catch {
      reportStorageError(
        key,
        `Não foi possível ler "${getStorageModuleLabel(key)}". O armazenamento local pode estar bloqueado.`
      );
      return { status: 'missing' };
    }
  }

  if (raw === null) {
    return { status: 'missing' };
  }
  try {
    if (!raw.trim()) {
      markKeyCorrupted(key);
      return { status: 'corrupted', raw };
    }
    const parsed: unknown = JSON.parse(raw);
    if (validator && !validator(parsed)) {
      markKeyCorrupted(key);
      return { status: 'corrupted', raw };
    }
    return { status: 'ok', value: parsed as T, raw };
  } catch {
    markKeyCorrupted(key);
    return { status: 'corrupted', raw };
  }
}

export function safeWriteJson(key: string, value: unknown): boolean {
  if (!databaseRuntimeActive && !canUseLocalStorage()) {
    return true;
  }
  if (isRestoreWriteLocked()) {
    return false;
  }
  const label = getStorageModuleLabel(key);
  if (corruptedKeys.has(key)) {
    markKeyCorrupted(
      key,
      `Gravação bloqueada em "${label}" (${key}) para preservar o dado corrompido original. Restaure um backup válido.`
    );
    return false;
  }
  try {
    const serialized = JSON.stringify(value);
    if (typeof serialized !== 'string') {
      throw new Error('Valor não serializável');
    }
    if (databaseRuntimeActive) {
      databaseCache.set(key, serialized);
      void enqueueDatabaseWrite(key, serialized);
      clearSaveErrorForKey(key);
      return true;
    }
    globalThis.localStorage.setItem(key, serialized);
    clearSaveErrorForKey(key);
    return true;
  } catch (err) {
    const quota = isQuotaExceededError(err);
    recordAlert({
      key,
      moduleLabel: label,
      kind: 'save_failed',
      message: quota
        ? `Falha ao salvar "${label}": espaço de armazenamento local cheio. Exporte ou mova backups para uma pasta e libere espaço imediatamente.`
        : `Falha ao salvar "${label}": armazenamento local bloqueado ou indisponível. Suas últimas alterações podem ser perdidas ao fechar.`,
    });
    return false;
  }
}

export function safeReadTextOrNull(key: string): string | null {
  if (databaseRuntimeActive) {
    return databaseCache.get(key) ?? null;
  }
  if (!canUseLocalStorage()) return null;
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function isArrayValue(val: unknown): val is unknown[] {
  return Array.isArray(val);
}
