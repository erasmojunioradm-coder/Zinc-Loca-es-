export type BackupReason =
  | 'manual'
  | 'automatico'
  | 'pre_atualizacao'
  | 'pre_restauracao'
  | 'pre_limpeza'
  | 'pre_treinamento'
  | 'treinamento';

export type UpdateCheckFrequency = 'startup' | '6h' | 'manual' | 'nunca';

export interface BackupSettings {
  githubOwner: string;
  githubRepo: string;
  isPrivateRepo: boolean;
  tokenVaultHint: string; // Nunca guarda token em texto puro na UI/export
  checkFrequency: UpdateCheckFrequency;
  autoDailyBackup: boolean;
  autoBackupTime: string;
  maxKeepCount: number;
  extraFolderPath: string;
  lastBackupAtIso: string | null;
}

export interface BackupRecord {
  id: string;
  fileName: string;
  createdAtIso: string;
  createdAtLabel: string;
  zincVersion: string;
  schemaVersion: number;
  sizeBytes: number;
  encrypted: boolean;
  integrityOk: boolean;
  sha256Prefix: string;
  reason: BackupReason;
  isTrainingBackup?: boolean;
  extraFolderSynced: boolean;
  storageMode?: 'file' | 'browser_legacy';
  filePath?: string;
  payloadRaw?: string; // Snapshot em JSON apenas para backups legados ou fallback sem pasta no navegador
}

export interface ReleaseAssetInfo {
  name: string;
  sizeBytes: number;
  downloadUrl: string;
  platform: 'windows' | 'linux' | 'other';
}

export interface AvailableRelease {
  tagName: string;
  version: string;
  publishedAtIso: string;
  publishedAtLabel: string;
  totalSizeBytes: number;
  releaseNotes: string;
  htmlUrl: string;
  assets: ReleaseAssetInfo[];
  isSimulatedTest?: boolean;
}

export type UpdateCheckState =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'update_available'
  | 'offline'
  | 'error';

export type UpdateWizardStage =
  | 'preflight'
  | 'backup'
  | 'download'
  | 'install'
  | 'complete';
