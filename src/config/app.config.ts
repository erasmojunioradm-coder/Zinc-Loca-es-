import { ZINC_VERSION } from '../version';

export interface AppRepositoryConfig {
  githubOwner: string;
  githubRepo: string;
  defaultPublic: boolean;
  defaultCheckFrequency: 'startup' | '6h' | 'manual' | 'nunca';
  maxBackupsToKeep: number;
  backupFolderLabel: string;
}

/**
 * Configuração central do repositório oficial de atualizações do ZiNC.
 * O dono do sistema também pode ajustar esses dados em Configurações > Atualizações.
 */
export const APP_UPDATE_CONFIG: AppRepositoryConfig = {
  githubOwner: 'erasmojunioradm-coder',
  githubRepo: 'Zinc-Loca-es-',
  defaultPublic: true,
  defaultCheckFrequency: '6h',
  maxBackupsToKeep: 15,
  backupFolderLabel: 'Documentos/ZiNC Backups',
};

export const CURRENT_APP_VERSION = ZINC_VERSION;
