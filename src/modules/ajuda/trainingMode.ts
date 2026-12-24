import { ZINC_MIGRATABLE_KEYS } from '../../data/relationalExtractor';
import { getRepository } from '../../data/repository';
import {
  canUseLocalStorage,
  deleteDatabaseCacheEntry,
  flushDatabaseWrites,
  isDatabaseRuntimeActive,
  rehydrateAllRegisteredStores,
  safeReadTextOrNull,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { useAgendaStore } from '../agenda/agendaStore';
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
import { useWhatsAppStore } from '../whatsapp/whatsappStore';
import { useSalonStore } from '../salao2d/salonStore';
import { useAssistantStore } from '../assistente/assistantStore';

export const TRAINING_MODE_ACTIVE_KEY = 'zinc_training_active_v1';
export const TRAINING_MODE_SNAPSHOT_KEY = 'zinc_training_real_snapshot_v1';
export const TRAINING_CHECKLIST_PROGRESS_KEY = 'zinc_training_checklist_v1';

/**
 * Chaves operacionais isoladas no Modo Treinamento.
 * Preserva integralmente `zinc_acesso_v1` (contas/permissões reais) e `zinc_backup_v1` (backups reais).
 */
export const TRAINING_SANDBOX_KEYS: readonly string[] = ZINC_MIGRATABLE_KEYS.filter(
  (k) => k !== 'zinc_acesso_v1' && k !== 'zinc_backup_v1'
);

interface TrainingSnapshotEnvelope {
  version: 1;
  createdAtIso: string;
  entries: Record<string, string | null>;
}

const memoryFlagMap = new Map<string, string>();

function readControlValue(key: string): string | null {
  if (canUseLocalStorage()) {
    try {
      return globalThis.localStorage.getItem(key);
    } catch {
      return memoryFlagMap.get(key) ?? null;
    }
  }
  return memoryFlagMap.get(key) ?? null;
}

function writeControlValue(key: string, value: string): void {
  memoryFlagMap.set(key, value);
  if (canUseLocalStorage()) {
    try {
      globalThis.localStorage.setItem(key, value);
    } catch {
      // Mantém controle em memória caso localStorage não esteja disponível
    }
  }
}

function removeControlValue(key: string): void {
  memoryFlagMap.delete(key);
  if (canUseLocalStorage()) {
    try {
      globalThis.localStorage.removeItem(key);
    } catch {
      // Ignora erro de remoção
    }
  }
}

export function isTrainingModeActive(): boolean {
  return readControlValue(TRAINING_MODE_ACTIVE_KEY) === '1';
}

export function getTrainingStartedAtIso(): string | null {
  const raw = readControlValue(TRAINING_MODE_SNAPSHOT_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TrainingSnapshotEnvelope>;
    return typeof parsed.createdAtIso === 'string' ? parsed.createdAtIso : null;
  } catch {
    return null;
  }
}

/**
 * Ativa o Modo Treinamento Isolado:
 * 1) Tira retrato exato de todos os dados operacionais reais em `zinc_training_real_snapshot_v1`.
 * 2) Carrega massa limpa de demonstração nas stores operacionais para prática livre da equipe.
 * Nunca altera contas de usuário reais (`zinc_acesso_v1`) nem os backups (`zinc_backup_v1`).
 */
export async function enterTrainingMode(): Promise<{
  ok: boolean;
  alreadyActive?: boolean;
  error?: string;
}> {
  if (isTrainingModeActive()) {
    return { ok: true, alreadyActive: true };
  }

  try {
    const entries: Record<string, string | null> = {};
    for (const key of TRAINING_SANDBOX_KEYS) {
      entries[key] = safeReadTextOrNull(key);
    }

    const envelope: TrainingSnapshotEnvelope = {
      version: 1,
      createdAtIso: new Date().toISOString(),
      entries,
    };

    writeControlValue(TRAINING_MODE_SNAPSHOT_KEY, JSON.stringify(envelope));
    writeControlValue(TRAINING_MODE_ACTIVE_KEY, '1');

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
  } catch (err) {
    removeControlValue(TRAINING_MODE_ACTIVE_KEY);
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Falha ao iniciar o modo treinamento.',
    };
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
  const raw = readControlValue(TRAINING_MODE_SNAPSHOT_KEY);
  if (!raw) {
    removeControlValue(TRAINING_MODE_ACTIVE_KEY);
    return { ok: false, restoredKeys: 0, error: 'Snapshot real de pré-treinamento não encontrado.' };
  }

  let parsed: TrainingSnapshotEnvelope;
  try {
    parsed = JSON.parse(raw) as TrainingSnapshotEnvelope;
    if (!parsed || parsed.version !== 1 || !parsed.entries || typeof parsed.entries !== 'object') {
      throw new Error('Formato de snapshot de treinamento inválido.');
    }
  } catch (err) {
    return {
      ok: false,
      restoredKeys: 0,
      error: err instanceof Error ? err.message : 'Falha ao ler snapshot de pré-treinamento.',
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
        safeWriteJson(key, decoded);
      }
      restoredKeys += 1;
    }

    await flushDatabaseWrites();
    rehydrateAllRegisteredStores();

    removeControlValue(TRAINING_MODE_ACTIVE_KEY);
    removeControlValue(TRAINING_MODE_SNAPSHOT_KEY);

    return { ok: true, restoredKeys };
  } catch (err) {
    return {
      ok: false,
      restoredKeys: 0,
      error: err instanceof Error ? err.message : 'Erro ao restaurar os dados reais da loja.',
    };
  }
}

export function loadTrainingChecklistProgress(): Record<string, boolean> {
  const raw = readControlValue(TRAINING_CHECKLIST_PROGRESS_KEY);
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
  writeControlValue(TRAINING_CHECKLIST_PROGRESS_KEY, JSON.stringify(progress));
}
