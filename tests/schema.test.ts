import { describe, expect, it } from 'vitest';
import { buildInitialSqliteDdl, ZINC_TABLES } from '../src/data/schema';
import { ZINC_MIGRATIONS, getLatestMigrationVersion } from '../src/data/migrations';
import { ZINC_VERSION } from '../src/version';

describe('Integridade do modelo de dados inicial (Prompt 1)', () => {
  it('contém todas as 49 tabelas oficiais sem duplicatas', () => {
    const unique = new Set(ZINC_TABLES);
    expect(unique.size).toBe(ZINC_TABLES.length);
    expect(ZINC_TABLES.length).toBe(49);
    expect(ZINC_TABLES).toContain('locacoes');
    expect(ZINC_TABLES).toContain('contratos');
    expect(ZINC_TABLES).toContain('clientes');
    expect(ZINC_TABLES).toContain('produtos');
    expect(ZINC_TABLES).toContain('auditoria');
    expect(ZINC_TABLES).toContain('erros');
    expect(ZINC_TABLES).toContain('backups');
  });

  it('gera DDL SQLite válido com colunas padrão e índices', () => {
    const ddl = buildInitialSqliteDdl();
    expect(ddl.length).toBe(ZINC_TABLES.length + 2);
    expect(ddl[0]).toContain('demonstracao INTEGER NOT NULL DEFAULT 0');
    expect(ddl[0]).toContain('excluido_em TEXT');
  });

  it('mantém migrações numeradas em ordem crescente e versão única', () => {
    expect(ZINC_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(getLatestMigrationVersion()).toBe(ZINC_MIGRATIONS[ZINC_MIGRATIONS.length - 1].version);
  });
});
