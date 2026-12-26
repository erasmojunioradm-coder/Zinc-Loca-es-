import { APP_SCHEMA_VERSION } from '../version';
import { BRAND_CONFIG } from '../config/brand.config';
import { APP_TABLES } from './schema';

export interface MigrationDef {
  version: number;
  name: string;
  description: string;
  tableCount: number;
}

/**
 * Registro numerado de migrações do LocaDecora Er. Jr.
 * Regra permanente: toda alteração futura de estrutura entra como nova migração numerada,
 * sem nunca apagar dados existentes do usuário.
 */
export const ZINC_MIGRATIONS: MigrationDef[] = [
  {
    version: 1,
    name: '001_estrutura_inicial',
    description:
      'Cria as 49 tabelas iniciais do negócio (configurações, acesso, clientes, catálogo, estoque, locações, contratos, financeiro, PDV, WhatsApp, mídia e backups) com soft delete, auditoria e marcador de demonstração.',
    tableCount: APP_TABLES.length,
  },
  {
    version: 2,
    name: '002_tema_claro_padrao',
    description:
      'Define o tema claro (light) como padrão inicial nas configurações visuais e migra instalações antigas que nunca alteraram o tema manualmente.',
    tableCount: APP_TABLES.length,
  },
  {
    version: APP_SCHEMA_VERSION,
    name: '003_migracao_estados_sqlite',
    description: `Cria as estruturas transacionais de estados de módulos (module_snapshots) e auditoria de paridade para operar o ${BRAND_CONFIG.shortName} diretamente no SQLite/IndexedDB com idempotência e rollback.`,
    tableCount: APP_TABLES.length,
  },
];

export function getLatestMigrationVersion(): number {
  return ZINC_MIGRATIONS[ZINC_MIGRATIONS.length - 1]?.version ?? 1;
}
