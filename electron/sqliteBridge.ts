import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { BRAND_CONFIG } from '../src/config/brand.config';
import { MIGRATIONS_AUDIT_TABLE } from '../src/config/storageKeys';
import { ZINC_MIGRATIONS } from '../src/data/migrations';
import { FACTORY_DEMO_RELATIONAL_IDS } from '../src/data/relationalExtractor';
import {
  buildInitialSqliteDdl,
  buildMigration003SqliteDdl,
  APP_TABLES,
  type AppTableName,
} from '../src/data/schema';
import type {
  BaseRecord,
  CreateInput,
  ListOptions,
  MigrationAuditRecord,
  ModuleSnapshotInput,
  ModuleSnapshotRecord,
  SelfTestResult,
} from '../src/data/types';
import { formatFriendlyNumber, getSequenceKey } from '../src/shared/utils/sequence';

/**
 * Gerenciador SQLite nativo (Desktop Electron) com 100% de consultas parametrizadas,
 * transações seguras, migrações versionadas e trilha de auditoria.
 */
export class SqliteDatabaseManager {
  private db: Database.Database | null = null;

  constructor(private readonly dbFilePath: string) {}

  private ensureOpen(): Database.Database {
    if (this.db) return this.db;
    const dir = path.dirname(this.dbFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const db = new Database(this.dbFilePath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    this.db = db;
    return db;
  }

  private assertValidTable(table: string): AppTableName {
    if (!APP_TABLES.includes(table as AppTableName)) {
      throw new Error(`Tabela não autorizada: ${table}`);
    }
    return table as AppTableName;
  }

  init(): void {
    const db = this.ensureOpen();
    const applyAll = db.transaction(() => {
      for (const ddl of buildInitialSqliteDdl()) {
        db.exec(ddl);
      }
      for (const ddl of buildMigration003SqliteDdl()) {
        db.exec(ddl);
      }
      const now = new Date().toISOString();
      const checkStmt = db.prepare('SELECT version FROM schema_migrations WHERE version = ?');
      const insertStmt = db.prepare(
        'INSERT INTO schema_migrations (id, version, name, applied_em) VALUES (?, ?, ?, ?)'
      );
      for (const mig of ZINC_MIGRATIONS) {
        const exists = checkStmt.get(mig.version);
        if (!exists) {
          if (mig.version === 2) {
            this.applyDefaultLightThemeMigration(db, now);
          }
          insertStmt.run(crypto.randomUUID(), mig.version, mig.name, now);
        }
      }
      this.ensureDefaultLightThemeSeed(db, now);
    });
    applyAll();
  }

  private ensureDefaultLightThemeSeed(db: Database.Database, now: string): void {
    const existing = db
      .prepare('SELECT id, dados FROM configuracoes WHERE id = ? AND excluido_em IS NULL')
      .get('cfg_aparencia_sistema') as { id: string; dados: string } | undefined;
    if (!existing) {
      db.prepare(
        `INSERT INTO configuracoes (id, numero, dados, criado_em, atualizado_em, criado_por, excluido_em, demonstracao)
         VALUES (?, ?, ?, ?, ?, 'sistema', NULL, 0)`
      ).run(
        'cfg_aparencia_sistema',
        'CFG-APARENCIA',
        JSON.stringify({
          chave: 'aparencia_sistema',
          sidebarTheme: 'light',
          userCustomizedTheme: false,
        }),
        now,
        now
      );
    }
  }

  private applyDefaultLightThemeMigration(db: Database.Database, now: string): void {
    const rows = db
      .prepare('SELECT id, dados FROM configuracoes WHERE excluido_em IS NULL')
      .all() as Array<{ id: string; dados: string }>;

    let foundCanonical = false;
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.dados || '{}') as Record<string, unknown>;
        if (row.id === 'cfg_aparencia_sistema' || parsed.chave === 'aparencia_sistema') {
          foundCanonical = true;
          if (parsed.userCustomizedTheme !== true) {
            const updated = {
              ...parsed,
              chave: 'aparencia_sistema',
              sidebarTheme: 'light',
              userCustomizedTheme: false,
            };
            db.prepare('UPDATE configuracoes SET dados = ?, atualizado_em = ? WHERE id = ?').run(
              JSON.stringify(updated),
              now,
              row.id
            );
          }
        }
      } catch {
        // Ignora JSON inválido de terceiros
      }
    }

    if (!foundCanonical) {
      this.ensureDefaultLightThemeSeed(db, now);
    }
  }

  getSchemaVersion(): number {
    this.init();
    const db = this.ensureOpen();
    const row = db.prepare('SELECT MAX(version) as v FROM schema_migrations').get() as
      | { v: number | null }
      | undefined;
    return row?.v ?? 0;
  }

  nextFriendlyNumber(prefix: string, year = new Date().getFullYear()): string {
    this.init();
    const db = this.ensureOpen();
    const key = getSequenceKey(prefix, year);
    const now = new Date().toISOString();

    const nextSeq = db.transaction(() => {
      const current = db
        .prepare('SELECT ultimo_valor FROM sequencias WHERE id = ?')
        .get(key) as { ultimo_valor: number } | undefined;
      const nextValue = (current?.ultimo_valor ?? 0) + 1;
      db.prepare(
        `INSERT INTO sequencias (id, prefixo, ano, ultimo_valor, atualizado_em)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET ultimo_valor = excluded.ultimo_valor, atualizado_em = excluded.atualizado_em`
      ).run(key, prefix.toUpperCase(), year, nextValue, now);
      return nextValue;
    })();

    return formatFriendlyNumber(prefix, year, nextSeq);
  }

  private writeAudit(
    db: Database.Database,
    acao: 'create' | 'update' | 'delete',
    tabela: AppTableName,
    registroId: string,
    actor: string,
    detalhe: Record<string, unknown>
  ): void {
    if (tabela === 'auditoria') return;
    const now = new Date().toISOString();
    const dados = JSON.stringify({ acao, tabela, registro_id: registroId, ...detalhe });
    db.prepare(
      `INSERT INTO auditoria (id, numero, dados, criado_em, atualizado_em, criado_por, excluido_em, demonstracao)
       VALUES (?, NULL, ?, ?, ?, ?, NULL, ?)`
    ).run(crypto.randomUUID(), dados, now, now, actor, detalhe.demonstracao ? 1 : 0);
  }

  create(tableRaw: AppTableName, input: CreateInput): BaseRecord {
    this.init();
    const table = this.assertValidTable(tableRaw);
    const db = this.ensureOpen();
    const now = new Date().toISOString();
    const numero =
      input.numero ?? (input.prefixoNumero ? this.nextFriendlyNumber(input.prefixoNumero) : null);
    const id = crypto.randomUUID();
    const criadoPor = input.criado_por ?? 'sistema';
    const demonstracao = Boolean(input.demonstracao);

    const record: BaseRecord = {
      id,
      numero,
      criado_em: now,
      atualizado_em: now,
      criado_por: criadoPor,
      excluido_em: null,
      demonstracao,
      dados: input.dados,
    };

    db.transaction(() => {
      db.prepare(
        `INSERT INTO ${table} (id, numero, dados, criado_em, atualizado_em, criado_por, excluido_em, demonstracao)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`
      ).run(
        record.id,
        record.numero,
        JSON.stringify(record.dados),
        record.criado_em,
        record.atualizado_em,
        record.criado_por,
        demonstracao ? 1 : 0
      );
      this.writeAudit(db, 'create', table, record.id, criadoPor, {
        numero: record.numero,
        demonstracao,
      });
    })();

    return record;
  }

  private mapRow(row: {
    id: string;
    numero: string | null;
    dados: string;
    criado_em: string;
    atualizado_em: string;
    criado_por: string;
    excluido_em: string | null;
    demonstracao: number;
  }): BaseRecord {
    let parsedDados: Record<string, unknown> = {};
    try {
      const candidate = JSON.parse(row.dados) as unknown;
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsedDados = candidate as Record<string, unknown>;
      }
    } catch {
      parsedDados = { _corrompido: true };
    }
    return {
      id: row.id,
      numero: row.numero,
      dados: parsedDados,
      criado_em: row.criado_em,
      atualizado_em: row.atualizado_em,
      criado_por: row.criado_por,
      excluido_em: row.excluido_em,
      demonstracao: row.demonstracao === 1,
    };
  }

  getById(tableRaw: AppTableName, id: string, includeDeleted = false): BaseRecord | null {
    this.init();
    const table = this.assertValidTable(tableRaw);
    const db = this.ensureOpen();
    const sql = includeDeleted
      ? `SELECT * FROM ${table} WHERE id = ?`
      : `SELECT * FROM ${table} WHERE id = ? AND excluido_em IS NULL`;
    const row = db.prepare(sql).get(id) as
      | {
          id: string;
          numero: string | null;
          dados: string;
          criado_em: string;
          atualizado_em: string;
          criado_por: string;
          excluido_em: string | null;
          demonstracao: number;
        }
      | undefined;
    return row ? this.mapRow(row) : null;
  }

  list(tableRaw: AppTableName, options?: ListOptions): BaseRecord[] {
    this.init();
    const table = this.assertValidTable(tableRaw);
    const db = this.ensureOpen();
    const clauses: string[] = [];
    if (!options?.includeDeleted) clauses.push('excluido_em IS NULL');
    if (options?.onlyDemo) clauses.push('demonstracao = 1');
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = options?.limit ?? -1;
    const offset = options?.offset ?? 0;

    const rows = db
      .prepare(`SELECT * FROM ${table} ${where} ORDER BY criado_em DESC LIMIT ? OFFSET ?`)
      .all(limit, offset) as Array<{
      id: string;
      numero: string | null;
      dados: string;
      criado_em: string;
      atualizado_em: string;
      criado_por: string;
      excluido_em: string | null;
      demonstracao: number;
    }>;
    return rows.map((r) => this.mapRow(r));
  }

  update(
    tableRaw: AppTableName,
    id: string,
    dadosPatch: Record<string, unknown>,
    actor = 'sistema'
  ): BaseRecord | null {
    this.init();
    const table = this.assertValidTable(tableRaw);
    const db = this.ensureOpen();

    return db.transaction(() => {
      const existing = this.getById(table, id, false);
      if (!existing) return null;
      const now = new Date().toISOString();
      const mergedDados = { ...existing.dados, ...dadosPatch };
      db.prepare(`UPDATE ${table} SET dados = ?, atualizado_em = ? WHERE id = ?`).run(
        JSON.stringify(mergedDados),
        now,
        id
      );
      this.writeAudit(db, 'update', table, id, actor, {
        campos: Object.keys(dadosPatch),
        demonstracao: existing.demonstracao,
      });
      return {
        ...existing,
        atualizado_em: now,
        dados: mergedDados,
      };
    })();
  }

  softDelete(tableRaw: AppTableName, id: string, actor = 'sistema'): boolean {
    this.init();
    const table = this.assertValidTable(tableRaw);
    const db = this.ensureOpen();

    return db.transaction(() => {
      const existing = this.getById(table, id, false);
      if (!existing) return false;
      const now = new Date().toISOString();
      db.prepare(`UPDATE ${table} SET excluido_em = ?, atualizado_em = ? WHERE id = ?`).run(
        now,
        now,
        id
      );
      this.writeAudit(db, 'delete', table, id, actor, {
        numero: existing.numero,
        demonstracao: existing.demonstracao,
      });
      return true;
    })();
  }

  hardDeleteForTest(tableRaw: AppTableName, id: string): boolean {
    this.init();
    const table = this.assertValidTable(tableRaw);
    const db = this.ensureOpen();
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
    return true;
  }

  clearDemoRecords(): number {
    this.init();
    const db = this.ensureOpen();
    return db.transaction(() => {
      let removed = 0;
      for (const table of APP_TABLES) {
        const legacyIds = FACTORY_DEMO_RELATIONAL_IDS[table];
        if (legacyIds && legacyIds.length > 0) {
          const placeholders = legacyIds.map(() => '?').join(', ');
          const res = db
            .prepare(`DELETE FROM ${table} WHERE demonstracao = 1 OR id IN (${placeholders})`)
            .run(...legacyIds);
          removed += res.changes;
        } else {
          const res = db.prepare(`DELETE FROM ${table} WHERE demonstracao = 1`).run();
          removed += res.changes;
        }
      }
      return removed;
    })();
  }

  saveModuleState(input: ModuleSnapshotInput): ModuleSnapshotRecord {
    this.init();
    const db = this.ensureOpen();
    const now = new Date().toISOString();

    return db.transaction(() => {
      db.prepare(
        `INSERT INTO module_snapshots (
           storage_key, module_label, payload_json, record_count,
           checksum_sha256, schema_version, migrated_from, atualizado_em
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(storage_key) DO UPDATE SET
           module_label = excluded.module_label,
           payload_json = excluded.payload_json,
           record_count = excluded.record_count,
           checksum_sha256 = excluded.checksum_sha256,
           schema_version = excluded.schema_version,
           migrated_from = excluded.migrated_from,
           atualizado_em = excluded.atualizado_em`
      ).run(
        input.storageKey,
        input.moduleLabel,
        input.payloadJson,
        input.recordCount,
        input.checksumSha256,
        input.schemaVersion,
        input.migratedFrom,
        now
      );

      if (input.relationalSync && input.relationalSync.length > 0) {
        for (const batch of input.relationalSync) {
          const table = this.assertValidTable(batch.table);
          const upsertStmt = db.prepare(
            `INSERT INTO ${table} (
               id, numero, dados, criado_em, atualizado_em, criado_por, excluido_em, demonstracao
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               numero = excluded.numero,
               dados = excluded.dados,
               atualizado_em = excluded.atualizado_em,
               excluido_em = excluded.excluido_em,
               demonstracao = excluded.demonstracao`
          );
          for (const row of batch.rows) {
            upsertStmt.run(
              row.id,
              row.numero ?? null,
              JSON.stringify(row.dados ?? {}),
              row.criado_em ?? now,
              row.atualizado_em ?? now,
              row.criado_por ?? 'sistema',
              row.excluido_em ?? null,
              row.demonstracao ? 1 : 0
            );
          }
        }
      }

      return {
        storageKey: input.storageKey,
        moduleLabel: input.moduleLabel,
        payloadJson: input.payloadJson,
        recordCount: input.recordCount,
        checksumSha256: input.checksumSha256,
        schemaVersion: input.schemaVersion,
        migratedFrom: input.migratedFrom,
        atualizado_em: now,
      };
    })();
  }

  getModuleState(storageKey: string): ModuleSnapshotRecord | null {
    this.init();
    const db = this.ensureOpen();
    const row = db
      .prepare(
        `SELECT storage_key, module_label, payload_json, record_count, checksum_sha256, schema_version, migrated_from, atualizado_em
         FROM module_snapshots WHERE storage_key = ?`
      )
      .get(storageKey) as
      | {
          storage_key: string;
          module_label: string;
          payload_json: string;
          record_count: number;
          checksum_sha256: string;
          schema_version: number;
          migrated_from: ModuleSnapshotRecord['migratedFrom'];
          atualizado_em: string;
        }
      | undefined;

    if (!row) return null;
    return {
      storageKey: row.storage_key,
      moduleLabel: row.module_label,
      payloadJson: row.payload_json,
      recordCount: row.record_count,
      checksumSha256: row.checksum_sha256,
      schemaVersion: row.schema_version,
      migratedFrom: row.migrated_from,
      atualizado_em: row.atualizado_em,
    };
  }

  listModuleStates(): ModuleSnapshotRecord[] {
    this.init();
    const db = this.ensureOpen();
    const rows = db
      .prepare(
        `SELECT storage_key, module_label, payload_json, record_count, checksum_sha256, schema_version, migrated_from, atualizado_em
         FROM module_snapshots ORDER BY storage_key ASC`
      )
      .all() as Array<{
      storage_key: string;
      module_label: string;
      payload_json: string;
      record_count: number;
      checksum_sha256: string;
      schema_version: number;
      migrated_from: ModuleSnapshotRecord['migratedFrom'];
      atualizado_em: string;
    }>;

    return rows.map((row) => ({
      storageKey: row.storage_key,
      moduleLabel: row.module_label,
      payloadJson: row.payload_json,
      recordCount: row.record_count,
      checksumSha256: row.checksum_sha256,
      schemaVersion: row.schema_version,
      migratedFrom: row.migrated_from,
      atualizado_em: row.atualizado_em,
    }));
  }

  deleteModuleState(storageKey: string): boolean {
    this.init();
    const db = this.ensureOpen();
    const res = db.prepare('DELETE FROM module_snapshots WHERE storage_key = ?').run(storageKey);
    return res.changes > 0;
  }

  recordMigrationAudit(entry: Omit<MigrationAuditRecord, 'id' | 'executed_em'>): void {
    this.init();
    const db = this.ensureOpen();
    db.prepare(
      `INSERT INTO ${MIGRATIONS_AUDIT_TABLE} (
         id, migration_key, status, parity_ok, backup_path, summary_json, executed_em
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      entry.migration_key,
      entry.status,
      entry.parity_ok ? 1 : 0,
      entry.backup_path,
      entry.summary_json,
      new Date().toISOString()
    );
  }

  getSafetyBackupsDir(): string {
    return path.resolve(path.join(path.dirname(this.dbFilePath), 'backups-migracao'));
  }

  async createSafetySnapshotFile(
    label = 'pre-migracao'
  ): Promise<{ ok: boolean; filePath?: string; error?: string }> {
    try {
      this.init();
      const db = this.ensureOpen();
      const dir = this.getSafetyBackupsDir();
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const safeLabel = label.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 48) || 'snapshot';
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const targetPath = path.join(dir, `zinc-${safeLabel}-${stamp}.sqlite`);
      await db.backup(targetPath);
      return { ok: true, filePath: targetPath };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao criar snapshot de segurança SQLite.',
      };
    }
  }

  restoreSafetySnapshotFile(filePath: string): { ok: boolean; error?: string } {
    try {
      const safetyDir = this.getSafetyBackupsDir();
      const resolved = path.resolve(filePath);
      if (!resolved.startsWith(`${safetyDir}${path.sep}`)) {
        return { ok: false, error: 'Caminho de snapshot fora da área segura de migração.' };
      }
      if (!fs.existsSync(resolved)) {
        return { ok: false, error: 'Snapshot de segurança SQLite não encontrado para reversão.' };
      }

      // Valida integridade do arquivo antes de substituir o banco ativo
      const verifyDb = new Database(resolved, { readonly: true });
      try {
        const integrity = verifyDb.pragma('integrity_check', { simple: true });
        if (integrity !== 'ok') {
          return { ok: false, error: 'Snapshot de segurança falhou na verificação de integridade.' };
        }
      } finally {
        verifyDb.close();
      }

      this.close();
      const walPath = `${this.dbFilePath}-wal`;
      const shmPath = `${this.dbFilePath}-shm`;
      if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
      if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);
      const tmpRestore = `${this.dbFilePath}.restore.${Date.now()}.tmp`;
      fs.copyFileSync(resolved, tmpRestore);
      fs.renameSync(tmpRestore, this.dbFilePath);
      this.init();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao restaurar snapshot SQLite.',
      };
    }
  }

  runSelfTest(): SelfTestResult {
    const start = Date.now();
    try {
      this.init();
      const created = this.create('notificacoes', {
        prefixoNumero: 'TST',
        criado_por: 'autoteste',
        demonstracao: true,
        dados: {
          titulo: `Autoteste SQLite Desktop ${BRAND_CONFIG.shortName}`,
          executado_em: new Date().toISOString(),
        },
      });
      const readBack = this.getById('notificacoes', created.id);
      if (!readBack || readBack.id !== created.id) {
        throw new Error('Falha ao reler registro no SQLite.');
      }
      this.hardDeleteForTest('notificacoes', created.id);
      const schemaVersion = this.getSchemaVersion();
      return {
        ok: true,
        mode: 'desktop',
        engineLabel: 'SQLite local (better-sqlite3 · IPC seguro)',
        schemaVersion,
        tableCount: APP_TABLES.length,
        recordId: created.id,
        friendlyNumber: created.numero ?? 'N/A',
        elapsedMs: Date.now() - start,
        checkedAtIso: new Date().toISOString(),
      };
    } catch (err) {
      return {
        ok: false,
        mode: 'desktop',
        engineLabel: 'SQLite local (better-sqlite3 · IPC seguro)',
        schemaVersion: 0,
        tableCount: APP_TABLES.length,
        recordId: '',
        friendlyNumber: '',
        elapsedMs: Date.now() - start,
        checkedAtIso: new Date().toISOString(),
        error: err instanceof Error ? err.message : 'Erro desconhecido no SQLite.',
      };
    }
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}
