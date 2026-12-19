import { ZINC_TABLES, type ZincTableName } from './schema';
import type {
  BaseRecord,
  CreateInput,
  ListOptions,
  SelfTestResult,
  ZincDesktopBridge,
  ZincRepository,
} from './types';

/**
 * Implementação Desktop (Electron + SQLite) via IPC tipado e validado com Zod.
 * As telas nunca chamam o SQLite diretamente: sempre passam por esta camada.
 */
export class SqliteIpcRepository implements ZincRepository {
  readonly mode = 'desktop' as const;
  readonly engineLabel = 'SQLite local (Desktop Electron · IPC seguro)';

  constructor(private readonly bridge: ZincDesktopBridge) {}

  async init(): Promise<void> {
    await this.bridge.repoInvoke('zinc:db:init', {});
  }

  async getSchemaVersion(): Promise<number> {
    return (await this.bridge.repoInvoke('zinc:db:schemaVersion', {})) as number;
  }

  getTableNames(): readonly ZincTableName[] {
    return ZINC_TABLES;
  }

  async create(table: ZincTableName, input: CreateInput): Promise<BaseRecord> {
    return (await this.bridge.repoInvoke('zinc:db:create', { table, input })) as BaseRecord;
  }

  async getById(table: ZincTableName, id: string, includeDeleted = false): Promise<BaseRecord | null> {
    return (await this.bridge.repoInvoke('zinc:db:getById', {
      table,
      id,
      includeDeleted,
    })) as BaseRecord | null;
  }

  async list(table: ZincTableName, options?: ListOptions): Promise<BaseRecord[]> {
    return (await this.bridge.repoInvoke('zinc:db:list', { table, options })) as BaseRecord[];
  }

  async update(
    table: ZincTableName,
    id: string,
    dadosPatch: Record<string, unknown>,
    actor = 'sistema'
  ): Promise<BaseRecord | null> {
    return (await this.bridge.repoInvoke('zinc:db:update', {
      table,
      id,
      dadosPatch,
      actor,
    })) as BaseRecord | null;
  }

  async softDelete(table: ZincTableName, id: string, actor = 'sistema'): Promise<boolean> {
    return (await this.bridge.repoInvoke('zinc:db:softDelete', {
      table,
      id,
      actor,
    })) as boolean;
  }

  async hardDeleteForTest(table: ZincTableName, id: string): Promise<boolean> {
    return (await this.bridge.repoInvoke('zinc:db:hardDeleteForTest', {
      table,
      id,
    })) as boolean;
  }

  async nextFriendlyNumber(prefix: string, year?: number): Promise<string> {
    return (await this.bridge.repoInvoke('zinc:db:nextNumber', { prefix, year })) as string;
  }

  async clearDemoRecords(): Promise<number> {
    return (await this.bridge.repoInvoke('zinc:db:clearDemo', {})) as number;
  }

  async runSelfTest(): Promise<SelfTestResult> {
    return (await this.bridge.repoInvoke('zinc:db:selfTest', {})) as SelfTestResult;
  }
}
