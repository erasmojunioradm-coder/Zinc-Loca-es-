import { create } from 'zustand';
import { APP_UPDATE_CONFIG } from '../../config/app.config';
import { BRAND_CONFIG } from '../../config/brand.config';
import { STORAGE_KEYS, STORAGE_PREFIX } from '../../config/storageKeys';
import { APP_SCHEMA_VERSION, ZINC_VERSION } from '../../version';
import { generateId } from '../../shared/utils/codes';
import { todayLocal } from '../../shared/utils/dates';
import { useAccessStore } from '../acesso/accessStore';
import { useAlertsStore } from '../painel/dashboardEngine';
import {
  canUseAnyPersistentStorage,
  clearCorruptedKeyFlag,
  enqueueDatabaseWrite,
  flushDatabaseWrites,
  getDatabaseCacheEntry,
  getDatabaseCacheSnapshot,
  isDatabaseRuntimeActive,
  isKeyCorrupted,
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
  setDatabaseCacheEntry,
} from '../../shared/storage/safeLocalStorage';
import {
  listAllSignedAttachments,
  restoreSerializedSignedAttachments,
  saveSignedAttachment,
  serializeSignedAttachments,
  type SerializedSignedAttachment,
} from '../contratos/signedAttachmentStorage';
import {
  buildBackupZipBytes,
  decodeAndVerifyBackupEnvelope,
  encodeBackupEnvelope,
  extractAttachmentsFromStoredZip,
  extractSnapshotJsonFromStoredZip,
  type ZipContractAttachmentEntry,
} from './backupCryptoAndZip';
import {
  createSimulatedTestRelease,
  fetchLatestGithubRelease,
  isRemoteVersionNewer,
  normalizeVersion,
} from './githubUpdateService';
import { isRestoreWriteLocked, setRestoreWriteLock } from './restoreLock';
import type {
  AvailableRelease,
  BackupReason,
  BackupRecord,
  BackupSettings,
  UpdateCheckState,
} from './types';

const STORAGE_KEY = STORAGE_KEYS.backup;

// Nunca inclui o próprio histórico de backups nem chaves de controle de treinamento no snapshot
const EXCLUDED_KEYS = new Set<string>([
  STORAGE_KEY,
  STORAGE_KEYS.trainingActive,
  STORAGE_KEYS.trainingRealSnapshot,
  STORAGE_KEYS.trainingChecklist,
]);

function isTrainingModeFlagSet(): boolean {
  try {
    if (isDatabaseRuntimeActive()) {
      return getDatabaseCacheEntry(STORAGE_KEYS.trainingActive) === '1';
    }
    if (typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage.getItem(STORAGE_KEYS.trainingActive) === '1';
    }
  } catch {
    // Se não for possível ler o controle, não presume treinamento ativo
  }
  return false;
}

interface PersistedBackupState {
  settings: BackupSettings;
  backups: BackupRecord[];
  skippedVersion: string | null;
  snoozedDateIso: string | null;
}

function canUseStorage(): boolean {
  return canUseAnyPersistentStorage();
}

function isTestRuntime(): boolean {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') {
      return true;
    }
  } catch {
    // Ambiente sem import.meta.env
  }
  try {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') {
      return true;
    }
  } catch {
    // Ambiente sem process.env
  }
  return false;
}

const DEFAULT_SETTINGS: BackupSettings = {
  githubOwner: APP_UPDATE_CONFIG.githubOwner,
  githubRepo: APP_UPDATE_CONFIG.githubRepo,
  isPrivateRepo: !APP_UPDATE_CONFIG.defaultPublic,
  tokenVaultHint: '',
  checkFrequency: APP_UPDATE_CONFIG.defaultCheckFrequency,
  autoDailyBackup: true,
  autoBackupTime: '19:00',
  maxKeepCount: APP_UPDATE_CONFIG.maxBackupsToKeep,
  extraFolderPath: APP_UPDATE_CONFIG.backupFolderLabel,
  lastBackupAtIso: null,
};

function isValidPersistedBackupState(val: unknown): val is Partial<PersistedBackupState> {
  if (!isPlainObject(val)) return false;
  return isPlainObject(val.settings) && Array.isArray(val.backups);
}

function loadState(): PersistedBackupState {
  const res = safeReadJson(STORAGE_KEY, isValidPersistedBackupState);
  if (res.status === 'corrupted') {
    return {
      settings: { ...DEFAULT_SETTINGS, autoDailyBackup: false },
      backups: [],
      skippedVersion: null,
      snoozedDateIso: null,
    };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    const mergedSettings: BackupSettings = { ...DEFAULT_SETTINGS, ...parsed.settings };
    if (
      mergedSettings.githubOwner === 'erasmojunior' &&
      mergedSettings.githubRepo === 'zinc-decor-festas'
    ) {
      mergedSettings.githubOwner = APP_UPDATE_CONFIG.githubOwner;
      mergedSettings.githubRepo = APP_UPDATE_CONFIG.githubRepo;
    }
    // Remove o antigo caminho padrão incompleto, mantendo pastas reais escolhidas pelo usuário
    if (mergedSettings.extraFolderPath === 'Documentos/ZiNC Backups') {
      mergedSettings.extraFolderPath = '';
    }
    return {
      settings: mergedSettings,
      backups: parsed.backups ?? [],
      skippedVersion: parsed.skippedVersion ?? null,
      snoozedDateIso: parsed.snoozedDateIso ?? null,
    };
  }
  return {
    settings: DEFAULT_SETTINGS,
    backups: [],
    skippedVersion: null,
    snoozedDateIso: null,
  };
}

function saveState(state: PersistedBackupState): boolean {
  if (!canUseStorage() || isRestoreWriteLocked()) return false;
  return safeWriteJson(STORAGE_KEY, state);
}

function toLocalDateKey(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function shouldRunDailyAutoBackup(
  settings: Pick<BackupSettings, 'autoDailyBackup' | 'autoBackupTime' | 'lastBackupAtIso'>,
  now: Date = new Date()
): boolean {
  if (!settings.autoDailyBackup) return false;
  const match = /^(\d{2}):(\d{2})$/.exec((settings.autoBackupTime || '').trim());
  if (!match) return false;
  const targetHour = Number(match[1]);
  const targetMin = Number(match[2]);
  if (targetHour < 0 || targetHour > 23 || targetMin < 0 || targetMin > 59) return false;

  const todayKey = toLocalDateKey(now);
  if (settings.lastBackupAtIso) {
    const lastDate = new Date(settings.lastBackupAtIso);
    if (!Number.isNaN(lastDate.getTime()) && toLocalDateKey(lastDate) >= todayKey) {
      return false;
    }
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = targetHour * 60 + targetMin;
  return nowMinutes >= targetMinutes;
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function resolveBackupEnvelopeJson(
  record: BackupRecord
): Promise<{
  ok: boolean;
  envelopeJson?: string;
  zipAttachments?: ZipContractAttachmentEntry[];
  error?: string;
}> {
  if (record.payloadRaw) {
    return { ok: true, envelopeJson: record.payloadRaw };
  }
  if (record.storageMode === 'file' && record.filePath) {
    if (typeof window === 'undefined' || !window.zincDesktop?.readBackupFile) {
      return {
        ok: false,
        error:
          `Este backup está salvo em arquivo local. Abra o ${BRAND_CONFIG.shortName} Desktop ou use "Importar arquivo (.zip / .json)".`,
      };
    }
    try {
      const readRes = await window.zincDesktop.readBackupFile({ filePath: record.filePath });
      if (!readRes.ok || !readRes.zipBase64) {
        return {
          ok: false,
          error: readRes.error || 'Arquivo de backup não encontrado na pasta configurada.',
        };
      }
      const zipBytes = base64ToBytes(readRes.zipBase64);
      const extracted = extractSnapshotJsonFromStoredZip(zipBytes);
      if (!extracted) {
        return {
          ok: false,
          error: `O arquivo .zip na pasta de backup está corrompido ou não pertence ao ${BRAND_CONFIG.shortName}.`,
        };
      }
      const zipAttachments = extractAttachmentsFromStoredZip(zipBytes);
      return { ok: true, envelopeJson: extracted, zipAttachments };
    } catch {
      return { ok: false, error: 'Não foi possível ler o arquivo de backup da pasta configurada.' };
    }
  }
  return {
    ok: false,
    error: 'Conteúdo do backup indisponível localmente. Importe o arquivo .zip salvo.',
  };
}

function isBackupPersistedInStorage(backupId: string, record?: BackupRecord): boolean {
  if (record?.storageMode === 'file' && record.extraFolderSynced && Boolean(record.filePath)) {
    return true;
  }
  if (!canUseStorage()) {
    return isTestRuntime();
  }
  try {
    const raw = isDatabaseRuntimeActive()
      ? getDatabaseCacheEntry(STORAGE_KEY)
      : globalThis.localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { backups?: Array<{ id?: string }> };
    return Array.isArray(parsed.backups) && parsed.backups.some((b) => b.id === backupId);
  } catch {
    return false;
  }
}

export function collectAllZincStoresSnapshot(): Record<string, unknown> {
  const snapshot: Record<string, unknown> = {};
  if (!canUseStorage()) {
    snapshot.__memoryOnly = true;
    return snapshot;
  }
  if (isDatabaseRuntimeActive()) {
    const dbSnap = getDatabaseCacheSnapshot();
    for (const [key, raw] of Object.entries(dbSnap)) {
      if (!key.startsWith(STORAGE_PREFIX) || EXCLUDED_KEYS.has(key)) continue;
      try {
        snapshot[key] = JSON.parse(raw);
      } catch {
        snapshot[key] = raw;
      }
    }
    return snapshot;
  }
  for (let i = 0; i < globalThis.localStorage.length; i += 1) {
    const key = globalThis.localStorage.key(i);
    if (!key || !key.startsWith(STORAGE_PREFIX) || EXCLUDED_KEYS.has(key)) continue;
    const raw = globalThis.localStorage.getItem(key);
    if (raw === null) continue;
    try {
      snapshot[key] = JSON.parse(raw);
    } catch {
      snapshot[key] = raw;
    }
  }
  return snapshot;
}

function extractRestorableEntries(data: Record<string, unknown>): Array<[string, string]> {
  const entries: Array<[string, string]> = [];
  for (const [key, val] of Object.entries(data)) {
    if (!key.startsWith(STORAGE_PREFIX) || EXCLUDED_KEYS.has(key)) continue;
    const str = typeof val === 'string' ? val : JSON.stringify(val);
    if (typeof str !== 'string') {
      throw new Error(`Valor inválido para a chave "${key}".`);
    }
    entries.push([key, str]);
  }
  return entries;
}

function countValidSnapshotKeys(data: Record<string, unknown>): number {
  if (!canUseStorage() && isTestRuntime() && data.__memoryOnly === true) {
    return Object.keys(data).length;
  }
  return extractRestorableEntries(data).length;
}

export function applySnapshotToStorage(data: Record<string, unknown>): number {
  if (!canUseStorage()) {
    return isTestRuntime() ? Object.keys(data).length : 0;
  }
  const entries = extractRestorableEntries(data);
  if (entries.length === 0) return 0;

  if (isDatabaseRuntimeActive()) {
    for (const [key, str] of entries) {
      setDatabaseCacheEntry(key, str);
      void enqueueDatabaseWrite(key, str);
      clearCorruptedKeyFlag(key);
    }
    return entries.length;
  }

  const previous = new Map<string, string | null>();
  for (const [key] of entries) {
    previous.set(key, globalThis.localStorage.getItem(key));
  }

  const writtenKeys: string[] = [];
  try {
    for (const [key, str] of entries) {
      globalThis.localStorage.setItem(key, str);
      writtenKeys.push(key);
    }
  } catch (err) {
    for (const key of writtenKeys) {
      const oldVal = previous.get(key);
      try {
        if (oldVal === null || oldVal === undefined) {
          globalThis.localStorage.removeItem(key);
        } else {
          globalThis.localStorage.setItem(key, oldVal);
        }
      } catch {
        // Melhor esforço de reversão caso o armazenamento permaneça indisponível
      }
    }
    throw err;
  }

  for (const key of writtenKeys) {
    clearCorruptedKeyFlag(key);
  }

  return writtenKeys.length;
}

function formatBackupFileStamp(d: Date): { fileStamp: string; label: string } {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return {
    fileStamp: `${yyyy}-${mm}-${dd}_${hh}-${min}`,
    label: `${dd}/${mm}/${yyyy} às ${hh}:${min}`,
  };
}

// Token de acesso somente-leitura guardado em memória/session vault (nunca exportado em texto puro)
let volatilePrivateToken = '';

export async function resolveInstalledVersion(): Promise<string> {
  const pkgVersion = normalizeVersion(ZINC_VERSION);
  if (typeof window !== 'undefined' && window.zincDesktop?.getAppInfo) {
    try {
      const info = await window.zincDesktop.getAppInfo();
      if (info?.version) {
        return normalizeVersion(info.version);
      }
    } catch {
      // Fallback para package.json
    }
  }
  return pkgVersion;
}

export interface BackupStoreState extends PersistedBackupState {
  installedVersion: string;
  checkState: UpdateCheckState;
  checkMessage: string;
  availableRelease: AvailableRelease | null;
  wizardOpen: boolean;

  updateSettings: (patch: Partial<BackupSettings>) => void;
  setPrivateToken: (token: string) => void;
  syncSecretVaultStatus: () => Promise<void>;
  setWizardOpen: (open: boolean) => void;

  createFullBackup: (input?: {
    reason?: BackupReason;
    password?: string;
    actorName?: string;
    allowTrainingBackup?: boolean;
  }) => Promise<{ ok: boolean; record?: BackupRecord; zipBytes?: Uint8Array; error?: string }>;

  getBackupZipBytes: (backupId: string) => Uint8Array | null;
  readBackupZipBytesAsync: (backupId: string) => Promise<Uint8Array | null>;

  restoreBackup: (input: {
    backupId: string;
    password?: string;
    actorName?: string;
  }) => Promise<{ ok: boolean; restoredKeys?: number; safetyBackupId?: string; error?: string }>;

  importExternalBackupJson: (input: {
    envelopeJson: string;
    password?: string;
    actorName?: string;
    zipAttachments?: ZipContractAttachmentEntry[];
  }) => Promise<{ ok: boolean; restoredKeys?: number; error?: string }>;

  deleteBackup: (backupId: string) => void;

  checkForUpdates: (actorName?: string) => Promise<{
    status: UpdateCheckState;
    message: string;
    release?: AvailableRelease;
  }>;
  simulateTestUpdate: (targetVersion?: string) => AvailableRelease;
  dismissTestOrVersion: (mode: 'skip' | 'tomorrow' | 'clear') => void;
}

const initial = loadState();

export const useBackupStore = create<BackupStoreState>((set, get) => ({
  ...initial,
  installedVersion: normalizeVersion(ZINC_VERSION),
  checkState: 'idle',
  checkMessage: 'Verificação automática configurada.',
  availableRelease: null,
  wizardOpen: false,

  updateSettings: (patch) =>
    set((state) => {
      const next: PersistedBackupState = {
        ...state,
        settings: {
          ...state.settings,
          ...patch,
          maxKeepCount: Math.max(1, Math.min(90, patch.maxKeepCount ?? state.settings.maxKeepCount)),
        },
      };
      saveState(next);
      return next;
    }),

  setPrivateToken: (token) => {
    const trimmed = token.trim();
    volatilePrivateToken = trimmed;
    const masked =
      trimmed.length > 8
        ? `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`
        : trimmed
        ? '•••••••• (cofre)'
        : '';

    if (typeof window !== 'undefined' && window.zincDesktop) {
      if (!trimmed && window.zincDesktop.deleteSecretToken) {
        void window.zincDesktop
          .deleteSecretToken({ key: 'github_update_token' })
          .then((status) => {
            get().updateSettings({ tokenVaultHint: status?.maskedHint ?? '' });
          })
          .catch(() => {
            get().updateSettings({ tokenVaultHint: '' });
          });
        return;
      }
      if (trimmed && window.zincDesktop.setSecretToken) {
        void window.zincDesktop
          .setSecretToken({ key: 'github_update_token', value: trimmed })
          .then((res) => {
            if (res?.ok) {
              volatilePrivateToken = '';
              get().updateSettings({ tokenVaultHint: res.maskedHint || masked });
            } else {
              get().updateSettings({ tokenVaultHint: '' });
              set({
                checkState: 'error',
                checkMessage:
                  res?.error ||
                  'Cofre criptografado do sistema indisponível. O token não foi gravado.',
              });
            }
          })
          .catch(() => {
            get().updateSettings({ tokenVaultHint: '' });
          });
        return;
      }
    }

    get().updateSettings({ tokenVaultHint: masked });
  },

  syncSecretVaultStatus: async () => {
    const resolvedVersion = await resolveInstalledVersion();
    if (resolvedVersion !== get().installedVersion) {
      set({ installedVersion: resolvedVersion });
    }
    if (typeof window === 'undefined' || !window.zincDesktop?.getSecretTokenStatus) {
      return;
    }
    try {
      const status = await window.zincDesktop.getSecretTokenStatus({
        key: 'github_update_token',
      });
      if (status?.hasSecret && status.maskedHint) {
        get().updateSettings({ tokenVaultHint: status.maskedHint });
      } else if (!status?.hasSecret && get().settings.tokenVaultHint) {
        get().updateSettings({ tokenVaultHint: '' });
      }
    } catch {
      // Ignora erro ao consultar status do cofre
    }
  },

  setWizardOpen: (open) => set({ wizardOpen: open }),

  createFullBackup: async (input) => {
    try {
      const trainingActive = isTrainingModeFlagSet();
      const requestedReason = input?.reason ?? 'manual';
      if (trainingActive) {
        if (requestedReason === 'automatico') {
          return {
            ok: false,
            error:
              'Backup automático pausado durante o Modo Treinamento para proteger seus dados reais.',
          };
        }
        if (!input?.allowTrainingBackup) {
          return {
            ok: false,
            error:
              'Backup bloqueado durante o Modo Treinamento para não misturar dados de exemplo aos seus backups reais. Saia do treinamento primeiro.',
          };
        }
      }
      const isTrainingBackup = trainingActive && Boolean(input?.allowTrainingBackup);
      const reason: BackupReason = isTrainingBackup ? 'treinamento' : requestedReason;
      const now = new Date();
      const createdAtIso = now.toISOString();
      const { fileStamp, label } = formatBackupFileStamp(now);
      const data = collectAllZincStoresSnapshot();
      const storedAttachments = await listAllSignedAttachments();
      const hasPassword = Boolean(input?.password && input.password.trim().length > 0);
      if (hasPassword && storedAttachments.length > 0) {
        // Quando protegido por senha AES-256, cifra os anexos junto com o snapshot
        data.__ldContractAttachments = serializeSignedAttachments(storedAttachments);
      }

      const { envelopeJson, encrypted, checksum } = await encodeBackupEnvelope({
        appVersion: ZINC_VERSION,
        schemaVersion: APP_SCHEMA_VERSION,
        createdAtIso,
        data,
        password: input?.password,
      });

      // Testa imediatamente a abertura e integridade antes de considerar válido
      const check = await decodeAndVerifyBackupEnvelope({
        envelopeJson,
        currentSchemaVersion: APP_SCHEMA_VERSION,
        password: input?.password,
      });
      if (!check.ok) {
        return { ok: false, error: check.error || 'Falha na verificação de integridade do backup.' };
      }

      const fileName = isTrainingBackup
        ? `${BRAND_CONFIG.shortName}_TREINAMENTO_backup_${fileStamp}_v${ZINC_VERSION}.zip`
        : `${BRAND_CONFIG.shortName}_backup_${fileStamp}_v${ZINC_VERSION}.zip`;
      const zipBytes = buildBackupZipBytes({
        fileNameBase: fileName,
        envelopeJson,
        appVersion: ZINC_VERSION,
        schemaVersion: APP_SCHEMA_VERSION,
        createdAtIso,
        // Em backups sem senha, grava os arquivos reais dentro do .zip em anexos-contratos/
        attachments: encrypted ? [] : storedAttachments,
      });

      let extraFolderSynced = false;
      let savedFilePath: string | undefined;
      const extraPath = get().settings.extraFolderPath?.trim();
      if (extraPath && typeof window !== 'undefined' && window.zincDesktop?.saveBackupToExtraFolder) {
        try {
          let binary = '';
          const bytes = new Uint8Array(zipBytes);
          const len = bytes.byteLength;
          for (let i = 0; i < len; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          const zipBase64 = btoa(binary);
          const saveRes = await window.zincDesktop.saveBackupToExtraFolder({
            targetDirectory: extraPath,
            fileName,
            zipBase64,
          });
          if (saveRes?.ok) {
            extraFolderSynced = true;
            savedFilePath = saveRes.savedPath;
          }
        } catch {
          extraFolderSynced = false;
        }
      }

      const storedInFile = Boolean(extraFolderSynced && savedFilePath);
      const record: BackupRecord = {
        id: `bkp-${generateId().slice(0, 8)}`,
        fileName,
        createdAtIso,
        createdAtLabel: label,
        appVersion: ZINC_VERSION,
        schemaVersion: APP_SCHEMA_VERSION,
        sizeBytes: zipBytes.byteLength,
        encrypted,
        integrityOk: true,
        sha256Prefix: checksum,
        reason,
        ...(isTrainingBackup ? { isTrainingBackup: true } : {}),
        extraFolderSynced,
        storageMode: storedInFile ? 'file' : 'browser_legacy',
        ...(storedInFile ? { filePath: savedFilePath } : { payloadRaw: envelopeJson }),
      };

      const prevState = get();
      const keepLimit = Math.max(1, prevState.settings.maxKeepCount);
      const nextBackups = [record, ...prevState.backups].slice(0, keepLimit);
      const nextPersisted: PersistedBackupState = {
        settings: isTrainingBackup
          ? prevState.settings
          : { ...prevState.settings, lastBackupAtIso: createdAtIso },
        backups: nextBackups,
        skippedVersion: prevState.skippedVersion,
        snoozedDateIso: prevState.snoozedDateIso,
      };

      const persistedOk =
        (!canUseStorage() && (storedInFile || isTestRuntime())) || saveState(nextPersisted);
      if (!persistedOk) {
        const corruptedBackupStore = isKeyCorrupted(STORAGE_KEY);
        return {
          ok: false,
          zipBytes,
          error: corruptedBackupStore
            ? 'O histórico local de backups está corrompido e foi preservado sem sobrescrever. Baixe e guarde o arquivo .zip gerado agora.'
            : 'Espaço de armazenamento local cheio para guardar o backup no histórico. Escolha uma pasta de backup ou baixe o arquivo .zip agora — nenhum backup antigo foi apagado.',
        };
      }

      set(nextPersisted);

      if (!isTrainingBackup) {
        useAlertsStore.getState().recordBackupNow();
      }
      useAccessStore
        .getState()
        .logAudit(
          'Backup',
          isTrainingBackup
            ? 'Backup de treinamento criado (isolado)'
            : 'Backup completo criado e verificado',
          `${fileName} (${encrypted ? 'AES-256' : 'Padrão'}${storedInFile ? ' · Pasta' : ''}) por ${input?.actorName ?? 'Sistema'}`
        );

      return { ok: true, record, zipBytes };
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('AES-256')
          ? err.message
          : 'Erro inesperado ao montar ou verificar o arquivo de backup.';
      return {
        ok: false,
        error: msg,
      };
    }
  },

  getBackupZipBytes: (backupId) => {
    const rec = get().backups.find((b) => b.id === backupId);
    if (!rec || !rec.payloadRaw) return null;
    return buildBackupZipBytes({
      fileNameBase: rec.fileName,
      envelopeJson: rec.payloadRaw,
      appVersion: rec.appVersion,
      schemaVersion: rec.schemaVersion,
      createdAtIso: rec.createdAtIso,
    });
  },

  readBackupZipBytesAsync: async (backupId) => {
    const rec = get().backups.find((b) => b.id === backupId);
    if (!rec) return null;
    if (rec.payloadRaw) {
      return buildBackupZipBytes({
        fileNameBase: rec.fileName,
        envelopeJson: rec.payloadRaw,
        appVersion: rec.appVersion,
        schemaVersion: rec.schemaVersion,
        createdAtIso: rec.createdAtIso,
      });
    }
    if (rec.storageMode === 'file' && rec.filePath && typeof window !== 'undefined' && window.zincDesktop?.readBackupFile) {
      try {
        const readRes = await window.zincDesktop.readBackupFile({ filePath: rec.filePath });
        if (readRes.ok && readRes.zipBase64) {
          return base64ToBytes(readRes.zipBase64);
        }
      } catch {
        return null;
      }
    }
    return null;
  },

  restoreBackup: async (input) => {
    if (isTrainingModeFlagSet()) {
      return {
        ok: false,
        error:
          'Restauração bloqueada durante o Modo Treinamento. Encerre o treinamento para restaurar backups.',
      };
    }
    if (isRestoreWriteLocked()) {
      return {
        ok: false,
        error: 'Uma restauração já está em andamento. Aguarde o aplicativo recarregar.',
      };
    }

    const target = get().backups.find((b) => b.id === input.backupId);
    if (!target) {
      return { ok: false, error: 'Backup selecionado não encontrado.' };
    }

    const envelopeRes = await resolveBackupEnvelopeJson(target);
    if (!envelopeRes.ok || !envelopeRes.envelopeJson) {
      return { ok: false, error: envelopeRes.error || 'Falha ao carregar o arquivo de backup.' };
    }

    const verified = await decodeAndVerifyBackupEnvelope({
      envelopeJson: envelopeRes.envelopeJson,
      currentSchemaVersion: APP_SCHEMA_VERSION,
      password: input.password,
    });

    if (!verified.ok || !verified.data) {
      return { ok: false, error: verified.error || 'Falha ao validar backup antes de restaurar.' };
    }

    let restorableCount = 0;
    try {
      restorableCount = countValidSnapshotKeys(verified.data);
    } catch {
      return { ok: false, error: 'Conteúdo do backup corrompido ou ilegível.' };
    }
    if (restorableCount === 0) {
      return {
        ok: false,
        error: `O backup selecionado não contém dados válidos do ${BRAND_CONFIG.shortName} para restaurar.`,
      };
    }

    // Backup de segurança obrigatório do estado atual antes de restaurar!
    const safety = await get().createFullBackup({
      reason: 'pre_restauracao',
      actorName: input.actorName ?? 'Segurança pré-restauração',
    });
    if (!safety.ok || !safety.record || !isBackupPersistedInStorage(safety.record.id, safety.record)) {
      return {
        ok: false,
        error:
          'Não foi possível salvar o backup de segurança pré-restauração no armazenamento local. Operação cancelada.',
      };
    }

    setRestoreWriteLock(true);
    try {
      const restoredKeys = applySnapshotToStorage(verified.data);
      if (restoredKeys === 0) {
        setRestoreWriteLock(false);
        return {
          ok: false,
          error: 'Nenhum dado pôde ser restaurado. Os dados atuais foram mantidos.',
        };
      }
      if (Array.isArray(verified.data.__ldContractAttachments)) {
        await restoreSerializedSignedAttachments(
          verified.data.__ldContractAttachments as SerializedSignedAttachment[]
        );
      }
      if (envelopeRes.zipAttachments && envelopeRes.zipAttachments.length > 0) {
        for (const att of envelopeRes.zipAttachments) {
          await saveSignedAttachment({
            storageKey: att.storageKey,
            fileName: att.fileName,
            mimeType: att.mimeType,
            bytes: att.bytes,
            savedAtIso: att.savedAtIso,
          });
        }
      }
      if (isDatabaseRuntimeActive()) {
        await flushDatabaseWrites();
      }
      // Não chama logAudit após gravar o snapshot: o accessStore ainda tem dados antigos
      // em memória e regravaria locadecora_acesso_v1 por cima do backup restaurado.
      // A trava permanece ativa até a recarga imediata do aplicativo.
      return {
        ok: true,
        restoredKeys,
        safetyBackupId: safety.record?.id,
      };
    } catch {
      setRestoreWriteLock(false);
      return {
        ok: false,
        error:
          'Falha ao gravar os dados restaurados (espaço insuficiente ou bloqueado). Os dados atuais foram mantidos intactos.',
      };
    }
  },

  importExternalBackupJson: async (input) => {
    if (isTrainingModeFlagSet()) {
      return {
        ok: false,
        error:
          'Importação bloqueada durante o Modo Treinamento. Encerre o treinamento para importar backups.',
      };
    }
    if (isRestoreWriteLocked()) {
      return {
        ok: false,
        error: 'Uma restauração já está em andamento. Aguarde o aplicativo recarregar.',
      };
    }

    const verified = await decodeAndVerifyBackupEnvelope({
      envelopeJson: input.envelopeJson,
      currentSchemaVersion: APP_SCHEMA_VERSION,
      password: input.password,
    });
    if (!verified.ok || !verified.data) {
      return { ok: false, error: verified.error };
    }

    let restorableCount = 0;
    try {
      restorableCount = countValidSnapshotKeys(verified.data);
    } catch {
      return { ok: false, error: 'Conteúdo do backup corrompido ou ilegível.' };
    }
    if (restorableCount === 0) {
      return {
        ok: false,
        error: `O arquivo informado não contém dados válidos do ${BRAND_CONFIG.shortName} para importar.`,
      };
    }

    const safety = await get().createFullBackup({
      reason: 'pre_restauracao',
      actorName: input.actorName ?? 'Importação externa',
    });
    if (!safety.ok || !safety.record || !isBackupPersistedInStorage(safety.record.id, safety.record)) {
      return {
        ok: false,
        error:
          'Não foi possível salvar o backup de segurança pré-importação no armazenamento local. Operação cancelada.',
      };
    }

    setRestoreWriteLock(true);
    try {
      const restoredKeys = applySnapshotToStorage(verified.data);
      if (restoredKeys === 0) {
        setRestoreWriteLock(false);
        return {
          ok: false,
          error: 'Nenhum dado pôde ser importado. Os dados atuais foram mantidos.',
        };
      }
      if (Array.isArray(verified.data.__ldContractAttachments)) {
        await restoreSerializedSignedAttachments(
          verified.data.__ldContractAttachments as SerializedSignedAttachment[]
        );
      }
      if (input.zipAttachments && input.zipAttachments.length > 0) {
        for (const att of input.zipAttachments) {
          await saveSignedAttachment({
            storageKey: att.storageKey,
            fileName: att.fileName,
            mimeType: att.mimeType,
            bytes: att.bytes,
            savedAtIso: att.savedAtIso,
          });
        }
      }
      if (isDatabaseRuntimeActive()) {
        await flushDatabaseWrites();
      }
      // Mantém a trava ativa até a recarga imediata do aplicativo para evitar sobrescrita.
      return { ok: true, restoredKeys };
    } catch {
      setRestoreWriteLock(false);
      return {
        ok: false,
        error:
          'Falha ao gravar os dados importados (espaço insuficiente ou bloqueado). Os dados atuais foram mantidos intactos.',
      };
    }
  },

  deleteBackup: (backupId) =>
    set((state) => {
      const backups = state.backups.filter((b) => b.id !== backupId);
      const next: PersistedBackupState = {
        ...state,
        settings: {
          ...state.settings,
          lastBackupAtIso: backups[0]?.createdAtIso ?? null,
        },
        backups,
      };
      saveState(next);
      return next;
    }),

  checkForUpdates: async (actorName) => {
    set({ checkState: 'checking', checkMessage: 'Consultando releases no GitHub...' });
    const installedVersion = await resolveInstalledVersion();
    const { settings, skippedVersion } = get();

    let res: Awaited<ReturnType<typeof fetchLatestGithubRelease>>;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      res = {
        status: 'offline',
        message: 'Sem conexão com a internet no momento. O sistema continua funcionando normalmente.',
      };
    } else if (typeof window !== 'undefined' && window.zincDesktop?.checkDesktopUpdate) {
      const ipcRes = await window.zincDesktop.checkDesktopUpdate({
        owner: settings.githubOwner,
        repo: settings.githubRepo,
        useStoredToken: settings.isPrivateRepo,
      });
      res = {
        status: ipcRes.status,
        message: ipcRes.message,
        release: ipcRes.release,
      };
    } else {
      res = await fetchLatestGithubRelease({
        owner: settings.githubOwner,
        repo: settings.githubRepo,
        currentVersion: installedVersion,
        token: settings.isPrivateRepo ? volatilePrivateToken : undefined,
      });
    }

    if (
      res.status === 'update_available' &&
      res.release &&
      isRemoteVersionNewer(res.release.version, installedVersion)
    ) {
      if (skippedVersion && normalizeVersion(skippedVersion) === normalizeVersion(res.release.version)) {
        set({
          installedVersion,
          checkState: 'up_to_date',
          availableRelease: null,
          checkMessage: `Versão ${res.release.tagName} pulada pelo usuário.`,
        });
        return { status: 'up_to_date', message: `Versão ${res.release.tagName} ignorada.` };
      }
      set({
        installedVersion,
        checkState: 'update_available',
        availableRelease: res.release,
        checkMessage: res.message,
      });
      if (actorName) {
        useAccessStore
          .getState()
          .logAudit('Atualizações', 'Verificou GitHub Releases', `${res.release.tagName} disponível`);
      }
      return { status: 'update_available', message: res.message, release: res.release };
    }

    const upToDateMessage =
      res.status === 'up_to_date' || res.status === 'update_available'
        ? `Você já está na versão mais recente (v${installedVersion}).`
        : res.message;

    set({
      installedVersion,
      checkState: res.status === 'update_available' ? 'up_to_date' : res.status,
      availableRelease: null,
      checkMessage: upToDateMessage,
    });
    return {
      status: res.status === 'update_available' ? 'up_to_date' : res.status,
      message: upToDateMessage,
    };
  },

  simulateTestUpdate: (targetVersion = '1.0.1') => {
    const release = createSimulatedTestRelease(targetVersion);
    set({
      checkState: 'update_available',
      availableRelease: release,
      checkMessage: `Modo de teste: versão ${release.tagName} pronta para testar o assistente!`,
    });
    return release;
  },

  dismissTestOrVersion: (mode) =>
    set((state) => {
      const todayIso = todayLocal();
      const nextSkipped =
        mode === 'skip' && state.availableRelease
          ? state.availableRelease.version
          : state.skippedVersion;
      const nextSnooze = mode === 'tomorrow' ? todayIso : state.snoozedDateIso;
      const next: PersistedBackupState = {
        settings: state.settings,
        backups: state.backups,
        skippedVersion: nextSkipped,
        snoozedDateIso: nextSnooze,
      };
      saveState(next);
      return {
        ...next,
        availableRelease: null,
        checkState: 'up_to_date',
        checkMessage:
          mode === 'skip'
            ? 'Versão pulada conforme solicitado.'
            : mode === 'tomorrow'
            ? 'Lembraremos você amanhã.'
            : 'Aviso recolhido.',
      };
    }),
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  const reloaded = loadState();
  useBackupStore.setState(reloaded);
});
