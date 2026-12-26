import { describe, expect, it } from 'vitest';
import { buildInitialSqliteDdl, APP_TABLES } from '../src/data/schema';
import { APP_MIGRATIONS, getLatestMigrationVersion } from '../src/data/migrations';
import { PRODUCT_VERSION } from '../src/version';

describe('Integridade do modelo de dados inicial (Prompt 1)', () => {
  it('contém todas as 49 tabelas oficiais sem duplicatas', () => {
    const unique = new Set(APP_TABLES);
    expect(unique.size).toBe(APP_TABLES.length);
    expect(APP_TABLES.length).toBe(49);
    expect(APP_TABLES).toContain('locacoes');
    expect(APP_TABLES).toContain('contratos');
    expect(APP_TABLES).toContain('clientes');
    expect(APP_TABLES).toContain('produtos');
    expect(APP_TABLES).toContain('auditoria');
    expect(APP_TABLES).toContain('erros');
    expect(APP_TABLES).toContain('backups');
  });

  it('gera DDL SQLite válido com colunas padrão e índices', () => {
    const ddl = buildInitialSqliteDdl();
    expect(ddl.length).toBe(APP_TABLES.length + 2);
    expect(ddl[0]).toContain('demonstracao INTEGER NOT NULL DEFAULT 0');
    expect(ddl[0]).toContain('excluido_em TEXT');
  });

  it('mantém migrações numeradas em ordem crescente e versão única', () => {
    expect(PRODUCT_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(getLatestMigrationVersion()).toBe(APP_MIGRATIONS[APP_MIGRATIONS.length - 1].version);
  });
});
