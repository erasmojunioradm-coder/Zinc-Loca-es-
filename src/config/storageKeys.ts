/**
 * Constantes centrais de armazenamento, bancos locais, backups e prefixos criptográficos.
 * Módulo TypeScript puro (sem React, CSS ou imagens) para uso em `src/` e `electron/`.
 */

export const STORAGE_PREFIX = 'locadecora_' as const;

export const SQLITE_DB_FILENAME = 'locadecora.sqlite' as const;
export const DEXIE_DB_NAME = `${STORAGE_PREFIX}db` as const;
export const SIGNED_ATTACHMENTS_IDB_NAME = `${STORAGE_PREFIX}signed_attachments_v1` as const;
export const MIGRATIONS_AUDIT_TABLE = `${STORAGE_PREFIX}migrations_audit` as const;

export const BACKUP_FORMAT = 'locadecora-backup-v1' as const;
export const BACKUP_SNAPSHOT_FILENAME = 'locadecora-database-snapshot.json' as const;

export const RECOVERY_KEY_PREFIX = 'LD' as const;
export const PASSWORD_PBKDF2_PREFIX = 'locadecora-pbkdf2' as const;
export const PIN_PBKDF2_PREFIX = 'locadecora-pin-pbkdf2' as const;

export const STORAGE_KEYS = {
  acesso: `${STORAGE_PREFIX}acesso_v1`,
  agenda: `${STORAGE_PREFIX}agenda_v1`,
  alertPrefs: `${STORAGE_PREFIX}alert_prefs_v1`,
  assistente: `${STORAGE_PREFIX}assistente_v1`,
  backup: `${STORAGE_PREFIX}backup_v1`,
  calculadora: `${STORAGE_PREFIX}calculadora_v1`,
  catalogo: `${STORAGE_PREFIX}catalogo_v1`,
  checklists: `${STORAGE_PREFIX}checklists_v1`,
  clientes: `${STORAGE_PREFIX}clientes_v1`,
  compras: `${STORAGE_PREFIX}compras_v1`,
  contador: `${STORAGE_PREFIX}contador_v1`,
  contratos: `${STORAGE_PREFIX}contratos_v1`,
  estoque: `${STORAGE_PREFIX}estoque_v1`,
  fidelizacao: `${STORAGE_PREFIX}fidelizacao_v1`,
  financeiro: `${STORAGE_PREFIX}financeiro_v1`,
  financeiroMetas: `${STORAGE_PREFIX}financeiro_metas_v1`,
  kitsGaleria: `${STORAGE_PREFIX}kits_galeria_v1`,
  locacaoAvancada: `${STORAGE_PREFIX}locacao_avancada_v1`,
  locacoes: `${STORAGE_PREFIX}locacoes_v1`,
  logistica: `${STORAGE_PREFIX}logistica_v1`,
  operacao: `${STORAGE_PREFIX}operacao_v1`,
  orcamentos: `${STORAGE_PREFIX}orcamentos_v1`,
  pdv: `${STORAGE_PREFIX}pdv_v1`,
  precificacao: `${STORAGE_PREFIX}precificacao_v1`,
  salao2d: `${STORAGE_PREFIX}salao_2d_v1`,
  vitrine: `${STORAGE_PREFIX}vitrine_v1`,
  whatsapp: `${STORAGE_PREFIX}whatsapp_v1`,
  sqliteMigration: `${STORAGE_PREFIX}sqlite_migration_v1`,
  trainingActive: `${STORAGE_PREFIX}training_active_v1`,
  trainingRealSnapshot: `${STORAGE_PREFIX}training_real_snapshot_v1`,
  trainingChecklist: `${STORAGE_PREFIX}training_checklist_v1`,
  sidebarTheme: `${STORAGE_PREFIX}sidebar_theme_v1`,
  sidebarThemeCustomized: `${STORAGE_PREFIX}sidebar_theme_customized_v1`,
  themeMigrated: `${STORAGE_PREFIX}theme_migrated_v1`,
  vitrineCart: `${STORAGE_PREFIX}vitrine_cart_v1`,
  vitrineOriginIg: `${STORAGE_PREFIX}orig_ig`,
} as const;

export const CONFIG_EXPORT_FILENAME = `${STORAGE_PREFIX}configuracoes_empresa.json` as const;
