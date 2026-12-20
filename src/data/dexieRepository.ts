import Dexie, { type Table } from 'dexie';
import { ZINC_TABLES, type ZincTableName } from './schema';
import {
  CreateInputSchema,
  type BaseRecord,
  type CreateInput,
  type ListOptions,
  type SelfTestResult,
  type ZincRepository,
} from './types';
import { ZINC_MIGRATIONS, getLatestMigrationVersion } from './migrations';
import { eventBus, formatFriendlyNumber, generateId, getSequenceKey } from '../shared/utils';

interface SequenceRow {
  id: string;
  prefixo: string;
  ano: number;
  ultimo_valor: number;
  atualizado_em: string;
}

interface MigrationRow {
  id: string;
  version: number;
  name: string;
  applied_em: string;
}

class ZincDexieDB extends Dexie {
  sequencias!: Table<SequenceRow, string>;
  schema_migrations!: Table<MigrationRow, string>;

  constructor() {
    super('zinc_decor_festas_db');

    const schemaMap: Record<string, string> = {
      sequencias: 'id, prefixo, ano',
      schema_migrations: 'id, &version',
    };

    for (const name of ZINC_TABLES) {
      schemaMap[name] = 'id, numero, criado_em, atualizado_em, excluido_em, demonstracao';
    }

    this.version(getLatestMigrationVersion()).stores(schemaMap);
  }

  getBusinessTable(name: ZincTableName): Table<BaseRecord, string> {
    return this.table<BaseRecord, string>(name);
  }
}

export class DexieRepository implements ZincRepository {
  readonly mode = 'preview' as const;
  readonly engineLabel = 'IndexedDB (Dexie · Preview no Navegador)';
  private db: ZincDexieDB;
  private initialized = false;

  constructor() {
    this.db = new ZincDexieDB();
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    await this.db.open();
    await this.runMigrations();
    this.initialized = true;
  }

  private async runMigrations(): Promise<void> {
    const now = new Date().toISOString();
    const configTable = this.db.getBusinessTable('configuracoes');
    await this.db.transaction('rw', [this.db.schema_migrations, configTable], async () => {
      for (const mig of ZINC_MIGRATIONS) {
        const exists = await this.db.schema_migrations.where('version').equals(mig.version).first();
        if (!exists) {
          if (mig.version === 2) {
            const existingCfg = await configTable.get('cfg_aparencia_sistema');
            if (!existingCfg) {
              await configTable.put({
                id: 'cfg_aparencia_sistema',
                numero: 'CFG-APARENCIA',
                criado_em: now,
                atualizado_em: now,
                criado_por: 'sistema',
                excluido_em: null,
                demonstracao: false,
                dados: {
                  chave: 'aparencia_sistema',
                  sidebarTheme: 'light',
                  userCustomizedTheme: false,
                },
              });
            } else if (existingCfg.dados?.userCustomizedTheme !== true) {
              await configTable.put({
                ...existingCfg,
                atualizado_em: now,
                dados: {
                  ...existingCfg.dados,
                  chave: 'aparencia_sistema',
                  sidebarTheme: 'light',
                  userCustomizedTheme: false,
                },
              });
            }
          }
          await this.db.schema_migrations.put({
            id: generateId(),
            version: mig.version,
            name: mig.name,
            applied_em: now,
          });
        }
      }
    });
  }

  async getSchemaVersion(): Promise<number> {
    await this.init();
    const rows = await this.db.schema_migrations.toArray();
    return rows.reduce((max, r) => (r.version > max ? r.version : max), 0);
  }

  getTableNames(): readonly ZincTableName[] {
    return ZINC_TABLES;
  }

  async nextFriendlyNumber(prefix: string, year = new Date().getFullYear()): Promise<string> {
    await this.init();
    const key = getSequenceKey(prefix, year);
    const now = new Date().toISOString();

    const nextSeq = await this.db.transaction('rw', this.db.sequencias, async () => {
      const current = await this.db.sequencias.get(key);
      const nextValue = (current?.ultimo_valor ?? 0) + 1;
      await this.db.sequencias.put({
        id: key,
        prefixo: prefix.toUpperCase(),
        ano: year,
        ultimo_valor: nextValue,
        atualizado_em: now,
      });
      return nextValue;
    });

    return formatFriendlyNumber(prefix, year, nextSeq);
  }

  private async writeAudit(
    acao: 'create' | 'update' | 'delete',
    tabela: ZincTableName,
    registroId: string,
    actor: string,
    detalhe: Record<string, unknown>
  ): Promise<void> {
    if (tabela === 'auditoria') return;
    const now = new Date().toISOString();
    await this.db.getBusinessTable('auditoria').put({
      id: generateId(),
      numero: null,
      criado_em: now,
      atualizado_em: now,
      criado_por: actor,
      excluido_em: null,
      demonstracao: Boolean(detalhe.demonstracao),
      dados: { acao, tabela, registro_id: registroId, ...detalhe },
    });
  }

  async create(table: ZincTableName, input: CreateInput): Promise<BaseRecord> {
    await this.init();
    const parsed = CreateInputSchema.parse(input);
    const now = new Date().toISOString();
    const numero =
      parsed.numero ??
      (parsed.prefixoNumero ? await this.nextFriendlyNumber(parsed.prefixoNumero) : null);

    const record: BaseRecord = {
      id: generateId(),
      numero,
      criado_em: now,
      atualizado_em: now,
      criado_por: parsed.criado_por ?? 'sistema',
      excluido_em: null,
      demonstracao: parsed.demonstracao ?? false,
      dados: parsed.dados,
    };

    const bizTable = this.db.getBusinessTable(table);
    const auditTable = this.db.getBusinessTable('auditoria');

    await this.db.transaction('rw', [bizTable, auditTable], async () => {
      await bizTable.put(record);
      await this.writeAudit('create', table, record.id, record.criado_por, {
        numero: record.numero,
        demonstracao: record.demonstracao,
      });
    });

    eventBus.emit('data:changed', { table, action: 'create' });
    return record;
  }

  async getById(
    table: ZincTableName,
    id: string,
    includeDeleted = false
  ): Promise<BaseRecord | null> {
    await this.init();
    const found = await this.db.getBusinessTable(table).get(id);
    if (!found) return null;
    if (!includeDeleted && found.excluido_em) return null;
    return found;
  }

  async list(table: ZincTableName, options?: ListOptions): Promise<BaseRecord[]> {
    await this.init();
    let rows = await this.db.getBusinessTable(table).toArray();
    if (!options?.includeDeleted) {
      rows = rows.filter((r) => r.excluido_em === null);
    }
    if (options?.onlyDemo) {
      rows = rows.filter((r) => r.demonstracao === true);
    }
    rows.sort((a, b) => b.criado_em.localeCompare(a.criado_em));
    const offset = options?.offset ?? 0;
    const limit = options?.limit ?? rows.length;
    return rows.slice(offset, offset + limit);
  }

  async update(
    table: ZincTableName,
    id: string,
    dadosPatch: Record<string, unknown>,
    actor = 'sistema'
  ): Promise<BaseRecord | null> {
    await this.init();
    const bizTable = this.db.getBusinessTable(table);
    const auditTable = this.db.getBusinessTable('auditoria');

    const updated = await this.db.transaction('rw', [bizTable, auditTable], async () => {
      const existing = await bizTable.get(id);
      if (!existing || existing.excluido_em) return null;
      const next: BaseRecord = {
        ...existing,
        atualizado_em: new Date().toISOString(),
        dados: { ...existing.dados, ...dadosPatch },
      };
      await bizTable.put(next);
      await this.writeAudit('update', table, id, actor, {
        campos: Object.keys(dadosPatch),
        demonstracao: next.demonstracao,
      });
      return next;
    });

    if (updated) eventBus.emit('data:changed', { table, action: 'update' });
    return updated;
  }

  async softDelete(table: ZincTableName, id: string, actor = 'sistema'): Promise<boolean> {
    await this.init();
    const bizTable = this.db.getBusinessTable(table);
    const auditTable = this.db.getBusinessTable('auditoria');

    const ok = await this.db.transaction('rw', [bizTable, auditTable], async () => {
      const existing = await bizTable.get(id);
      if (!existing || existing.excluido_em) return false;
      const now = new Date().toISOString();
      await bizTable.put({ ...existing, excluido_em: now, atualizado_em: now });
      await this.writeAudit('delete', table, id, actor, {
        numero: existing.numero,
        demonstracao: existing.demonstracao,
      });
      return true;
    });

    if (ok) eventBus.emit('data:changed', { table, action: 'delete' });
    return ok;
  }

  async hardDeleteForTest(table: ZincTableName, id: string): Promise<boolean> {
    await this.init();
    await this.db.getBusinessTable(table).delete(id);
    return true;
  }

  async clearDemoRecords(): Promise<number> {
    await this.init();
    let removed = 0;
    for (const table of ZINC_TABLES) {
      const bizTable = this.db.getBusinessTable(table);
      const demoRows = (await bizTable.toArray()).filter((r) => r.demonstracao);
      if (demoRows.length > 0) {
        await bizTable.bulkDelete(demoRows.map((r) => r.id));
        removed += demoRows.length;
      }
    }
    eventBus.emit('data:changed', { table: 'demonstracao', action: 'delete' });
    return removed;
  }

  async runSelfTest(): Promise<SelfTestResult> {
    const start = performance.now();
    try {
      await this.init();
      const created = await this.create('notificacoes', {
        prefixoNumero: 'TST',
        criado_por: 'autoteste',
        demonstracao: true,
        dados: {
          titulo: 'Autoteste da base ZiNC',
          executado_em: new Date().toISOString(),
        },
      });
      const readBack = await this.getById('notificacoes', created.id);
      if (!readBack || readBack.id !== created.id) {
        throw new Error('Falha ao reler o registro gravado no IndexedDB.');
      }
      await this.hardDeleteForTest('notificacoes', created.id);

      const schemaVersion = await this.getSchemaVersion();
      eventBus.emit('data:changed', { table: 'notificacoes', action: 'selftest' });

      return {
        ok: true,
        mode: this.mode,
        engineLabel: this.engineLabel,
        schemaVersion,
        tableCount: ZINC_TABLES.length,
        recordId: created.id,
        friendlyNumber: created.numero ?? 'N/A',
        elapsedMs: Math.round(performance.now() - start),
        checkedAtIso: new Date().toISOString(),
      };
    } catch (err) {
      return {
        ok: false,
        mode: this.mode,
        engineLabel: this.engineLabel,
        schemaVersion: 0,
        tableCount: ZINC_TABLES.length,
        recordId: '',
        friendlyNumber: '',
        elapsedMs: Math.round(performance.now() - start),
        checkedAtIso: new Date().toISOString(),
        error: err instanceof Error ? err.message : 'Erro desconhecido no autoteste.',
      };
    }
  }
}
