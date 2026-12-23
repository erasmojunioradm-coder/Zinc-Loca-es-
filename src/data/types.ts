import { z } from 'zod';
import type { ZincTableName } from './schema';

export type RuntimeMode = 'preview' | 'desktop';

export interface BaseRecord {
  id: string;
  numero?: string | null;
  criado_em: string;
  atualizado_em: string;
  criado_por: string;
  excluido_em: string | null;
  demonstracao: boolean;
  dados: Record<string, unknown>;
}

export interface ListOptions {
  includeDeleted?: boolean;
  onlyDemo?: boolean;
  limit?: number;
  offset?: number;
}

export interface CreateInput {
  numero?: string | null;
  prefixoNumero?: string;
  criado_por?: string;
  demonstracao?: boolean;
  dados: Record<string, unknown>;
}

export interface SelfTestResult {
  ok: boolean;
  mode: RuntimeMode;
  engineLabel: string;
  schemaVersion: number;
  tableCount: number;
  recordId: string;
  friendlyNumber: string;
  elapsedMs: number;
  checkedAtIso: string;
  error?: string;
}

export const CreateInputSchema = z.object({
  numero: z.string().max(64).nullable().optional(),
  prefixoNumero: z.string().max(12).optional(),
  criado_por: z.string().max(120).optional(),
  demonstracao: z.boolean().optional(),
  dados: z.record(z.string(), z.unknown()),
});

export interface ZincRepository {
  readonly mode: RuntimeMode;
  readonly engineLabel: string;

  init(): Promise<void>;
  getSchemaVersion(): Promise<number>;
  getTableNames(): readonly ZincTableName[];

  create(table: ZincTableName, input: CreateInput): Promise<BaseRecord>;
  getById(table: ZincTableName, id: string, includeDeleted?: boolean): Promise<BaseRecord | null>;
  list(table: ZincTableName, options?: ListOptions): Promise<BaseRecord[]>;
  update(
    table: ZincTableName,
    id: string,
    dadosPatch: Record<string, unknown>,
    actor?: string
  ): Promise<BaseRecord | null>;
  softDelete(table: ZincTableName, id: string, actor?: string): Promise<boolean>;
  hardDeleteForTest(table: ZincTableName, id: string): Promise<boolean>;
  nextFriendlyNumber(prefix: string, year?: number): Promise<string>;
  runSelfTest(): Promise<SelfTestResult>;
  clearDemoRecords(): Promise<number>;
}

export interface DesktopUpdateInstallPayload {
  downloadUrl: string;
  fileName: string;
  version: string;
}

export interface DesktopUpdateProgress {
  stage: 'checking' | 'downloading' | 'ready' | 'opening' | 'error';
  percent?: number;
  message: string;
}

export interface DesktopUpdateInstallResult {
  ok: boolean;
  mode: 'windows_updater' | 'windows_silent' | 'linux_deb';
  downloadedPath?: string;
  installedAndRelaunching?: boolean;
  error?: string;
}

/**
 * Interface mínima exposta pelo Electron preload (window.zincDesktop).
 */
export interface ZincDesktopBridge {
  isDesktop: true;
  minimizeWindow: () => void;
  maximizeWindow: () => void;
  toggleMaximize: () => void;
  closeWindow: () => void;
  windowAction: (action: 'minimize' | 'maximize' | 'close') => Promise<void>;
  repoInvoke: (channel: string, payload: unknown) => Promise<unknown>;
  getAppInfo: () => Promise<{ version: string; platform: string; userDataPath: string }>;
  checkDesktopUpdate?: (payload: { owner: string; repo: string }) => Promise<{
    status: 'up_to_date' | 'update_available' | 'error';
    currentVersion: string;
    remoteVersion?: string;
    message: string;
  }>;
  installDesktopUpdate?: (
    payload: DesktopUpdateInstallPayload
  ) => Promise<DesktopUpdateInstallResult>;
  onUpdateProgress?: (handler: (progress: DesktopUpdateProgress) => void) => () => void;
  saveBackupToExtraFolder?: (payload: {
    targetDirectory: string;
    fileName: string;
    zipBase64: string;
  }) => Promise<{ ok: boolean; savedPath?: string; error?: string }>;
  selectBackupFolder?: () => Promise<{
    ok: boolean;
    path?: string;
    canceled?: boolean;
    error?: string;
  }>;
  readBackupFile?: (payload: {
    filePath: string;
  }) => Promise<{ ok: boolean; zipBase64?: string; error?: string }>;
  saveSignedContractAttachment?: (payload: {
    storageKey: string;
    fileName: string;
    mimeType: string;
    contentBase64: string;
  }) => Promise<{ ok: boolean; storageKey?: string; error?: string }>;
  readSignedContractAttachment?: (payload: {
    storageKey: string;
  }) => Promise<{
    ok: boolean;
    fileName?: string;
    mimeType?: string;
    contentBase64?: string;
    error?: string;
  }>;
  listSignedContractAttachments?: () => Promise<{
    ok: boolean;
    items?: Array<{
      storageKey: string;
      fileName: string;
      mimeType: string;
      savedAtIso: string;
      contentBase64: string;
    }>;
    error?: string;
  }>;
  openSignedContractAttachment?: (payload: {
    storageKey: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  getWhatsAppStatus?: () => Promise<{
    configured: boolean;
    apiVersion: string;
    phoneNumberIdMasked: string | null;
  }>;
  sendWhatsAppMessage?: (payload: {
    phone: string;
    message: string;
    templateName?: string;
    languageCode?: string;
    templateParams?: string[];
  }) => Promise<{
    ok: boolean;
    configured?: boolean;
    messageId?: string;
    error?: string;
  }>;
  onMainProcessError?: (
    handler: (payload: { source: string; message: string; stack?: string }) => void
  ) => () => void;
}


declare global {
  interface Window {
    zincDesktop?: ZincDesktopBridge;
  }
}

