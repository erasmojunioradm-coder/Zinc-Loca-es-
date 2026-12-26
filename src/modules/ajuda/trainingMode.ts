import { APP_SCHEMA_VERSION } from '../../version';
import { STORAGE_KEYS } from '../../config/storageKeys';
import { sha256HexFast, ZINC_MIGRATABLE_KEYS } from '../../data/relationalExtractor';
import { getRepository } from '../../data/repository';
import {
  canUseLocalStorage,
  deleteDatabaseCacheEntry,
  flushDatabaseWrites,
  getDatabaseCacheEntry,
  isDatabaseRuntimeActive,
  rehydrateAllRegisteredStores,
  safeReadTextOrNull,
  safeWriteJson,
  setDatabaseCacheEntry,
} from '../../shared/storage/safeLocalStorage';
import { useAgendaStore } from '../agenda/agendaStore';
import { useAssistantStore } from '../assistente/assistantStore';
import { useBackupStore } from '../backup/backupStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { DEFAULT_CHECKLIST_TEMPLATES } from '../checklists/checklistEngine';
import { CHECKLISTS_STORAGE_KEY, useChecklistsStore } from '../checklists/checklistStore';
import { useCustomersStore } from '../clientes/customersStore';
import { useContractsStore } from '../contratos/contractsStore';
import { useStockStore } from '../estoque/stockStore';
import { useAccountantStore } from '../financeiro/accountantStore';
import { useFinanceStore } from '../financeiro/financeStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { useOperationStore } from '../operacao/operationStore';
import { useQuotesStore } from '../orcamentos/quotesStore';
import { usePdvStore } from '../pdv/pdvStore';
import { useSalonStore } from '../salao2d/salonStore';
import { useWhatsAppStore } from '../whatsapp/whatsappStore';

export const TRAINING_MODE_ACTIVE_KEY = STORAGE_KEYS.trainingActive;
export const TRAINING_MODE_SNAPSHOT_KEY = STORAGE_KEYS.trainingRealSnapshot;
export const TRAINING_CHECKLIST_PROGRESS_KEY = STORAGE_KEYS.trainingChecklist;

export const TRAINING_PROTECT_ERROR_MESSAGE =
  'Não foi possível proteger seus dados; o treinamento não foi iniciado';

const FILE_BACKUP_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Chaves operacionais isoladas no Modo Treinamento.
 * Preserva integralmente `locadecora_acesso_v1` (contas/permissões reais) e `locadecora_backup_v1` (backups reais).
 */
export const TRAINING_SANDBOX_KEYS: readonly string[] = ZINC_MIGRATABLE_KEYS.filter(
  (k) => k !== STORAGE_KEYS.acesso && k !== STORAGE_KEYS.backup
);

interface TrainingSnapshotEnvelope {
  version: 1;
  createdAtIso: string;
  preBackupId?: string;
  preBackupFileName?: string;
  entries: Record<string, string | null>;
}

export interface VerifiedPreTrainingFileBackup {
  backupId: string;
  fileName: string;
  createdAtIso?: string;
  sha256Prefix?: string;
}

export interface EnterTrainingModeOptions {
  /**
   * Comprovação de um backup em arquivo (.zip) concluído imediatamente antes de entrar
   * (por exemplo, salvo na pasta local ou baixado no navegador).
   */
  fileBackupVerified?: VerifiedPreTrainingFileBackup;
}

export interface TrainingStartupInspection {
  active: boolean;
  hasValidSnapshot: boolean;
  startedAtIso: string | null;
}

function readControlValueSync(key: string): string | null {
  if (isDatabaseRuntimeActive()) {
    return getDatabaseCacheEntry(key);
  }
  if (canUseLocalStorage()) {
    try {
      return globalThis.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return null;
}

async function readControlValueDurable(key: string): Promise<string | null> {
  if (isDatabaseRuntimeActive()) {
    const repo = getRepository();
    const record = await repo.getModuleState(key);
    if (record && typeof record.payloadJson === 'string') {
      setDatabaseCacheEntry(key, record.payloadJson);
      return record.payloadJson;
    }
    return getDatabaseCacheEntry(key);
  }
  return readControlValueSync(key);
}

/**
 * Grava uma chave de controle no mesmo armazenamento dos dados reais (SQLite/Dexie quando ativo,
 * ou localStorage no fallback legado) e LÊ DE VOLTA para comprovar que foi persistida por inteiro.
 * Nunca guarda silenciosamente apenas em memória.
 */
async function persistAndVerifyControlValue(key: string, value: string): Promise<boolean> {
  if (isDatabaseRuntimeActive()) {
    const repo = getRepository();
    try {
      await repo.saveModuleState({
        storageKey: key,
        moduleLabel:
          key === TRAINING_MODE_SNAPSHOT_KEY
            ? 'Cópia de Segurança Pré-Treinamento'
            : 'Controle do Modo Treinamento',
        payloadJson: value,
        recordCount: 1,
        checksumSha256: await sha256HexFast(value),
        schemaVersion: APP_SCHEMA_VERSION,
        migratedFrom: repo.mode === 'desktop' ? 'sqlite' : 'dexie',
      });
      const readBack = await repo.getModuleState(key);
      if (!readBack || readBack.payloadJson !== value) {
        return false;
      }
      setDatabaseCacheEntry(key, value);
      return true;
    } catch {
      return false;
    }
  }

  if (!canUseLocalStorage()) {
    return false;
  }

  try {
    globalThis.localStorage.setItem(key, value);
    const readBack = globalThis.localStorage.getItem(key);
    return readBack === value;
  } catch {
    return false;
  }
}

async function removeControlValueDurable(key: string): Promise<void> {
  if (isDatabaseRuntimeActive()) {
    deleteDatabaseCacheEntry(key);
    try {
      await getRepository().deleteModuleState(key);
    } catch {
      // Melhor esforço ao limpar chave após restauração concluída
    }
  }
  if (canUseLocalStorage()) {
    try {
      globalThis.localStorage.removeItem(key);
    } catch {
      // Ignora erro de remoção
    }
  }
}

function parseSnapshotEnvelope(raw: string | null): TrainingSnapshotEnvelope | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TrainingSnapshotEnvelope>;
    if (!parsed || parsed.version !== 1 || !parsed.entries || typeof parsed.entries !== 'object') {
      return null;
    }
    return parsed as TrainingSnapshotEnvelope;
  } catch {
    return null;
  }
}

export function isTrainingModeActive(): boolean {
  return readControlValueSync(TRAINING_MODE_ACTIVE_KEY) === '1';
}

export function getTrainingStartedAtIso(): string | null {
  const parsed = parseSnapshotEnvelope(readControlValueSync(TRAINING_MODE_SNAPSHOT_KEY));
  return typeof parsed?.createdAtIso === 'string' ? parsed.createdAtIso : null;
}

/**
 * Verifica se há um backup em arquivo (.zip) válido e recente (não originado de treinamento).
 */
export function resolveVerifiedPreTrainingFileBackup(
  explicit?: VerifiedPreTrainingFileBackup
): VerifiedPreTrainingFileBackup | null {
  if (explicit && explicit.backupId.trim() && explicit.fileName.trim()) {
    const matching = useBackupStore
      .getState()
      .backups.find((b) => b.id === explicit.backupId && b.integrityOk && !b.isTrainingBackup);
    if (matching) {
      return {
        backupId: matching.id,
        fileName: matching.fileName,
        createdAtIso: matching.createdAtIso,
        sha256Prefix: matching.sha256Prefix,
      };
    }
    return null;
  }

  const nowMs = Date.now();
  const recentFileBackup = useBackupStore.getState().backups.find((b) => {
    if (!b.integrityOk || b.isTrainingBackup || b.reason === 'treinamento') return false;
    if (b.storageMode !== 'file' || !b.extraFolderSynced) return false;
    const createdMs = new Date(b.createdAtIso).getTime();
    return Number.isFinite(createdMs) && nowMs - createdMs <= FILE_BACKUP_MAX_AGE_MS;
  });

  if (!recentFileBackup) return null;
  return {
    backupId: recentFileBackup.id,
    fileName: recentFileBackup.fileName,
    createdAtIso: recentFileBackup.createdAtIso,
    sha256Prefix: recentFileBackup.sha256Prefix,
  };
}

/**
 * Inspeciona o estado persistido do Modo Treinamento ao reabrir o programa.
 * Se o programa foi fechado durante o treinamento, retorna `active: true` para que
 * a tela inicial avise claramente e permita restaurar os dados reais antes de mostrar qualquer tela.
 */
export async function inspectTrainingStateOnStartup(): Promise<TrainingStartupInspection> {
  const activeRaw = await readControlValueDurable(TRAINING_MODE_ACTIVE_KEY);
  const active = activeRaw === '1';
  if (!active) {
    return { active: false, hasValidSnapshot: false, startedAtIso: null };
  }
  const snapshotRaw = await readControlValueDurable(TRAINING_MODE_SNAPSHOT_KEY);
  const envelope = parseSnapshotEnvelope(snapshotRaw);
  return {
    active: true,
    hasValidSnapshot: Boolean(envelope),
    startedAtIso: envelope?.createdAtIso ?? null,
  };
}

/**
 * Ativa o Modo Treinamento Isolado com blindagem contra perda de dados:
 * 1) Exige um backup em arquivo (.zip) válido e bem-sucedido antes de iniciar.
 * 2) Grava a cópia dos dados reais (`locadecora_training_real_snapshot_v1`) no mesmo banco dos dados reais
 *    e lê de volta para confirmar integridade antes de alterar qualquer dado.
 * 3) Só depois de confirmar a cópia é que carrega os dados de demonstração.
 */
export async function enterTrainingMode(
  options?: EnterTrainingModeOptions
): Promise<{
  ok: boolean;
  alreadyActive?: boolean;
  requiresFileBackup?: boolean;
  error?: string;
}> {
  if (isTrainingModeActive()) {
    return { ok: true, alreadyActive: true };
  }

  const verifiedBackup = resolveVerifiedPreTrainingFileBackup(options?.fileBackupVerified);
  if (!verifiedBackup) {
    return {
      ok: false,
      requiresFileBackup: true,
      error:
        'Salve um backup em arquivo (.zip) bem-sucedido antes de iniciar o Modo Treinamento.',
    };
  }

  // 1) Monta o retrato completo dos dados operacionais reais
  const entries: Record<string, string | null> = {};
  for (const key of TRAINING_SANDBOX_KEYS) {
    entries[key] = safeReadTextOrNull(key);
  }

  const envelope: TrainingSnapshotEnvelope = {
    version: 1,
    createdAtIso: new Date().toISOString(),
    preBackupId: verifiedBackup.backupId,
    preBackupFileName: verifiedBackup.fileName,
    entries,
  };

  const serializedEnvelope = JSON.stringify(envelope);

  // 2) Grava a cópia de segurança e lê de volta para conferir que ficou completa
  const snapshotSaved = await persistAndVerifyControlValue(
    TRAINING_MODE_SNAPSHOT_KEY,
    serializedEnvelope
  );
  if (!snapshotSaved) {
    await removeControlValueDurable(TRAINING_MODE_SNAPSHOT_KEY);
    return { ok: false, error: TRAINING_PROTECT_ERROR_MESSAGE };
  }

  // Confere se o conteúdo lido de volta faz parse e contém todas as chaves esperadas
  const verifyRaw = await readControlValueDurable(TRAINING_MODE_SNAPSHOT_KEY);
  const verifyParsed = parseSnapshotEnvelope(verifyRaw);
  const allKeysPresent =
    verifyRaw === serializedEnvelope &&
    Boolean(verifyParsed) &&
    TRAINING_SANDBOX_KEYS.every((k) => Object.prototype.hasOwnProperty.call(verifyParsed!.entries, k));

  if (!allKeysPresent) {
    await removeControlValueDurable(TRAINING_MODE_SNAPSHOT_KEY);
    return { ok: false, error: TRAINING_PROTECT_ERROR_MESSAGE };
  }

  // 3) Grava e confere a bandeira de treinamento ativo antes de alterar as stores
  const flagSaved = await persistAndVerifyControlValue(TRAINING_MODE_ACTIVE_KEY, '1');
  if (!flagSaved) {
    await removeControlValueDurable(TRAINING_MODE_ACTIVE_KEY);
    await removeControlValueDurable(TRAINING_MODE_SNAPSHOT_KEY);
    return { ok: false, error: TRAINING_PROTECT_ERROR_MESSAGE };
  }

  try {
    // Reinicia apenas as stores operacionais com dados de demonstração seguros para treinamento
    useCatalogStore.getState().resetDemoCatalog();
    useCustomersStore.getState().resetDemoCustomers();
    useKitsGalleryStore.getState().resetDemoKitsGallery();
    useRentalsStore.getState().resetDemoRentals();
    useAdvancedRentalsStore.getState().resetDemoAdvanced();
    useContractsStore.getState().resetDemoContracts();
    useQuotesStore.getState().resetDemoQuotes();
    useStockStore.getState().resetDemoStock();
    useOperationStore.getState().resetDemoOperation();
    useFinanceStore.getState().resetDemoFinance();
    useAccountantStore.getState().resetDemoAccountant();
    usePdvStore.getState().resetDemoPdv();
    useWhatsAppStore.getState().resetDemoWhatsApp();
    useAgendaStore.getState().resetDemoAgenda();
    useSalonStore.getState().resetDemoSalons();
    useAssistantStore.getState().resetDismissedActions();

    // Limpa checklists de prática sem afetar dados salvos no snapshot
    const cleanChecklists = {
      templates: [...DEFAULT_CHECKLIST_TEMPLATES],
      progressByRentalId: {},
    };
    useChecklistsStore.setState(cleanChecklists);
    safeWriteJson(CHECKLISTS_STORAGE_KEY, cleanChecklists);

    await flushDatabaseWrites();
    return { ok: true };
  } catch {
    // Se algo falhou ao carregar dados de exemplo, restaura imediatamente os dados reais
    await exitTrainingMode();
    return { ok: false, error: TRAINING_PROTECT_ERROR_MESSAGE };
  }
}

/**
 * Encerra o Modo Treinamento e restaura 100% dos dados reais capturados na entrada.
 */
export async function exitTrainingMode(): Promise<{
  ok: boolean;
  restoredKeys: number;
  error?: string;
}> {
  const raw = await readControlValueDurable(TRAINING_MODE_SNAPSHOT_KEY);
  const parsed = parseSnapshotEnvelope(raw);
  if (!parsed) {
    return {
      ok: false,
      restoredKeys: 0,
      error:
        'Cópia de segurança pré-treinamento não encontrada ou inválida. Restaure o backup em arquivo (.zip) salvo antes de entrar no treinamento.',
    };
  }

  try {
    let restoredKeys = 0;
    const repo = isDatabaseRuntimeActive() ? getRepository() : null;

    for (const key of TRAINING_SANDBOX_KEYS) {
      const savedVal = parsed.entries[key];
      if (savedVal === null || savedVal === undefined) {
        deleteDatabaseCacheEntry(key);
        if (canUseLocalStorage()) {
          try {
            globalThis.localStorage.removeItem(key);
          } catch {
            // Ignora falha ao remover chave
          }
        }
        if (repo) {
          await repo.deleteModuleState(key).catch(() => {});
        }
      } else {
        let decoded: unknown = savedVal;
        try {
          decoded = JSON.parse(savedVal);
        } catch {
          decoded = savedVal;
        }
        const okWrite = safeWriteJson(key, decoded);
        if (!okWrite) {
          throw new Error(`Falha ao restaurar módulo "${key}".`);
        }
      }
      restoredKeys += 1;
    }

    await flushDatabaseWrites();
    rehydrateAllRegisteredStores();

    await removeControlValueDurable(TRAINING_MODE_ACTIVE_KEY);
    await removeControlValueDurable(TRAINING_MODE_SNAPSHOT_KEY);

    return { ok: true, restoredKeys };
  } catch (err) {
    return {
      ok: false,
      restoredKeys: 0,
      error: err instanceof Error ? err.message : 'Erro ao restaurar os dados reais da loja.',
    };
  }
}

export async function recoverTrainingModeOnStartup(): Promise<{
  wasActive: boolean;
  restored: boolean;
  restoredKeys: number;
  error?: string;
}> {
  const status = await inspectTrainingStateOnStartup();
  if (!status.active) {
    return { wasActive: false, restored: false, restoredKeys: 0 };
  }
  const exited = await exitTrainingMode();
  return {
    wasActive: true,
    restored: exited.ok,
    restoredKeys: exited.restoredKeys,
    error: exited.error,
  };
}

export function loadTrainingChecklistProgress(): Record<string, boolean> {
  const raw = readControlValueSync(TRAINING_CHECKLIST_PROGRESS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === true) out[k] = true;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveTrainingChecklistProgress(progress: Record<string, boolean>): void {
  const serialized = JSON.stringify(progress);
  if (isDatabaseRuntimeActive()) {
    setDatabaseCacheEntry(TRAINING_CHECKLIST_PROGRESS_KEY, serialized);
    void sha256HexFast(serialized)
      .then((checksumSha256) =>
        getRepository().saveModuleState({
          storageKey: TRAINING_CHECKLIST_PROGRESS_KEY,
          moduleLabel: 'Checklist de Treinamento',
          payloadJson: serialized,
          recordCount: Object.keys(progress).length,
          checksumSha256,
          schemaVersion: APP_SCHEMA_VERSION,
          migratedFrom: getRepository().mode === 'desktop' ? 'sqlite' : 'dexie',
        })
      )
      .catch(() => {});
    return;
  }
  if (canUseLocalStorage()) {
    try {
      globalThis.localStorage.setItem(TRAINING_CHECKLIST_PROGRESS_KEY, serialized);
    } catch {
      // Ignora erro de progresso opcional do roteiro
    }
  }
}
