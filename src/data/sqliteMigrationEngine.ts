import { APP_SCHEMA_VERSION } from '../version';
import { STORAGE_KEYS } from '../config/storageKeys';
import {
  activateDatabaseRuntime,
  canUseLocalStorage,
  getStorageModuleLabel,
  rehydrateAllRegisteredStores,
  reportStorageError,
} from '../shared/storage/safeLocalStorage';
import {
  countModuleRecords,
  extractRelationalBatchesForModule,
  sha256HexFast,
  ZINC_MIGRATABLE_KEYS,
} from './relationalExtractor';
import type { ModuleSnapshotRecord, ZincRepository } from './types';

export const SQLITE_MIGRATION_RECEIPT_KEY = STORAGE_KEYS.sqliteMigration;

export interface PerKeyParityMetric {
  count: number;
  sha256: string;
}

export interface ParitySnapshotMetrics {
  totalKeys: number;
  totalRecords: number;
  perKey: Record<string, PerKeyParityMetric>;
  clientesCount: number;
  produtosCount: number;
  totalEstoqueUnidades: number;
  locacoesCount: number;
  locacoesTotalCents: number;
  locacoesPagoCents: number;
  contratosCount: number;
  orcamentosCount: number;
  orcamentosTotalCents: number;
  pdvSalesCount: number;
  pdvTotalCents: number;
  financePayablesCount: number;
  financePayablesCents: number;
  financeManualReceivablesCount: number;
  financeReceivablesCents: number;
  accessUsersCount: number;
}

export interface ParityVerificationResult {
  ok: boolean;
  mismatches: string[];
}

export interface SafeMigrationOptions {
  injectParityMismatchForTest?: boolean;
  keepLegacyKeys?: boolean;
  onPreMigrationBackup?: (snapshotEntries: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

export interface SafeMigrationResult {
  ok: boolean;
  hadLegacyData: boolean;
  migratedKeys: number;
  skippedUnchangedKeys: number;
  clearedLegacyKeys: number;
  rolledBack: boolean;
  backupFilePath?: string;
  mismatches: string[];
  antes?: ParitySnapshotMetrics;
  depois?: ParitySnapshotMetrics;
  error?: string;
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asArr(val: unknown): Record<string, unknown>[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object');
}

function intNum(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.trunc(val) : 0;
}

/**
 * Calcula métricas financeiras (em centavos inteiros), quantidades e checksums
 * por módulo para provar paridade total Antes × Depois da migração.
 */
export async function computeModuleParityMetrics(
  rawEntries: Map<string, string>
): Promise<ParitySnapshotMetrics> {
  const perKey: Record<string, PerKeyParityMetric> = {};
  let totalRecords = 0;

  let clientesCount = 0;
  let produtosCount = 0;
  let totalEstoqueUnidades = 0;
  let locacoesCount = 0;
  let locacoesTotalCents = 0;
  let locacoesPagoCents = 0;
  let contratosCount = 0;
  let orcamentosCount = 0;
  let orcamentosTotalCents = 0;
  let pdvSalesCount = 0;
  let pdvTotalCents = 0;
  let financePayablesCount = 0;
  let financePayablesCents = 0;
  let financeManualReceivablesCount = 0;
  let financeReceivablesCents = 0;
  let accessUsersCount = 0;

  for (const [key, raw] of rawEntries.entries()) {
    const sha256 = await sha256HexFast(raw);
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = raw;
    }
    const count = countModuleRecords(key, parsed);
    perKey[key] = { count, sha256 };
    totalRecords += count;

    switch (key) {
      case STORAGE_KEYS.clientes: {
        const list = asArr(parsed);
        clientesCount = list.length;
        break;
      }
      case STORAGE_KEYS.catalogo: {
        const items = asArr(asObj(parsed).items);
        produtosCount = items.length;
        for (const it of items) {
          totalEstoqueUnidades += intNum(it.estoqueTotal);
        }
        break;
      }
      case STORAGE_KEYS.locacoes: {
        const rentals = asArr(parsed);
        locacoesCount = rentals.length;
        for (const r of rentals) {
          locacoesTotalCents += intNum(r.totalCents);
          locacoesPagoCents += intNum(r.valorPagoCents);
        }
        break;
      }
      case STORAGE_KEYS.contratos: {
        const contracts = asArr(asObj(parsed).contracts);
        contratosCount = contracts.length;
        break;
      }
      case STORAGE_KEYS.orcamentos: {
        const quotes = asArr(parsed);
        orcamentosCount = quotes.length;
        for (const q of quotes) {
          orcamentosTotalCents += intNum(q.totalCents);
        }
        break;
      }
      case STORAGE_KEYS.pdv: {
        const sales = asArr(asObj(parsed).sales);
        pdvSalesCount = sales.length;
        for (const s of sales) {
          pdvTotalCents += intNum(s.totalCents);
        }
        break;
      }
      case STORAGE_KEYS.financeiro: {
        const fin = asObj(parsed);
        const payables = asArr(fin.payables);
        const recs = asArr(fin.manualReceivables);
        financePayablesCount = payables.length;
        financeManualReceivablesCount = recs.length;
        for (const p of payables) {
          financePayablesCents += intNum(p.valorCents);
        }
        for (const r of recs) {
          financeReceivablesCents += intNum(r.valorCents);
        }
        break;
      }
      case STORAGE_KEYS.acesso: {
        const users = asArr(asObj(parsed).users);
        accessUsersCount = users.length;
        break;
      }
      default:
        break;
    }
  }

  return {
    totalKeys: rawEntries.size,
    totalRecords,
    perKey,
    clientesCount,
    produtosCount,
    totalEstoqueUnidades,
    locacoesCount,
    locacoesTotalCents,
    locacoesPagoCents,
    contratosCount,
    orcamentosCount,
    orcamentosTotalCents,
    pdvSalesCount,
    pdvTotalCents,
    financePayablesCount,
    financePayablesCents,
    financeManualReceivablesCount,
    financeReceivablesCents,
    accessUsersCount,
  };
}

export function verifyMigrationParity(
  antes: ParitySnapshotMetrics,
  depois: ParitySnapshotMetrics
): ParityVerificationResult {
  const mismatches: string[] = [];

  const scalarChecks: Array<[keyof Omit<ParitySnapshotMetrics, 'perKey'>, string]> = [
    ['totalKeys', 'Total de módulos'],
    ['totalRecords', 'Total geral de registros'],
    ['clientesCount', 'Quantidade de clientes'],
    ['produtosCount', 'Quantidade de produtos'],
    ['totalEstoqueUnidades', 'Soma de unidades em estoque'],
    ['locacoesCount', 'Quantidade de locações'],
    ['locacoesTotalCents', 'Soma total de locações (centavos)'],
    ['locacoesPagoCents', 'Soma valor pago em locações (centavos)'],
    ['contratosCount', 'Quantidade de contratos'],
    ['orcamentosCount', 'Quantidade de orçamentos'],
    ['orcamentosTotalCents', 'Soma total de orçamentos (centavos)'],
    ['pdvSalesCount', 'Quantidade de vendas PDV'],
    ['pdvTotalCents', 'Soma total de vendas PDV (centavos)'],
    ['financePayablesCount', 'Quantidade de contas a pagar'],
    ['financePayablesCents', 'Soma de contas a pagar (centavos)'],
    ['financeManualReceivablesCount', 'Quantidade de recebíveis manuais'],
    ['financeReceivablesCents', 'Soma de recebíveis manuais (centavos)'],
    ['accessUsersCount', 'Quantidade de usuários'],
  ];

  for (const [field, label] of scalarChecks) {
    if (antes[field] !== depois[field]) {
      mismatches.push(`${label}: Antes=${antes[field]} × Depois=${depois[field]}`);
    }
  }

  for (const [key, beforeMetric] of Object.entries(antes.perKey)) {
    const afterMetric = depois.perKey[key];
    if (!afterMetric) {
      mismatches.push(`Módulo ausente após migração: ${key}`);
      continue;
    }
    if (beforeMetric.count !== afterMetric.count) {
      mismatches.push(
        `Contagem divergente em ${key}: Antes=${beforeMetric.count} × Depois=${afterMetric.count}`
      );
    }
    if (beforeMetric.sha256 !== afterMetric.sha256) {
      mismatches.push(`Checksum SHA-256 divergente em ${key}`);
    }
  }

  return {
    ok: mismatches.length === 0,
    mismatches,
  };
}

function collectLegacyLocalStorageEntries(): Map<string, string> {
  const entries = new Map<string, string>();
  if (!canUseLocalStorage()) return entries;

  for (const key of ZINC_MIGRATABLE_KEYS) {
    try {
      const raw = globalThis.localStorage.getItem(key);
      if (raw !== null && raw.trim().length > 0) {
        entries.set(key, raw);
      }
    } catch {
      // Ignora leitura falhada de uma chave isolada
    }
  }
  return entries;
}

export function createDatabaseWriter(repo: ZincRepository): (key: string, serializedJson: string) => Promise<void> {
  return async (key: string, serializedJson: string) => {
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(serializedJson);
    } catch {
      parsed = serializedJson;
    }
    const recordCount = countModuleRecords(key, parsed);
    const checksumSha256 = await sha256HexFast(serializedJson);
    const relationalSync = extractRelationalBatchesForModule(key, parsed);

    await repo.saveModuleState({
      storageKey: key,
      moduleLabel: getStorageModuleLabel(key),
      payloadJson: serializedJson,
      recordCount,
      checksumSha256,
      schemaVersion: APP_SCHEMA_VERSION,
      migratedFrom: repo.mode === 'desktop' ? 'sqlite' : 'dexie',
      relationalSync,
    });
  };
}

function snapshotsToMap(snapshots: ModuleSnapshotRecord[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const snap of snapshots) {
    map.set(snap.storageKey, snap.payloadJson);
  }
  return map;
}

/**
 * Executa a Etapa 0 + Migração Progressiva Segura do localStorage legado para SQLite/Dexie:
 * 1) Gera backup de segurança obrigatório (.sqlite no Desktop + callback ZIP opcional) ANTES de gravar.
 * 2) Grava de forma idempotente em `module_snapshots` + sincroniza tabelas relacionais `APP_TABLES`.
 * 3) Verifica paridade 100% Antes × Depois (contagens, totais em centavos e SHA-256).
 * 4) Em caso de falha/divergência, executa rollback automático e preserva `localStorage` intacto.
 * 5) Em sucesso, ativa o runtime de banco, limpa as chaves antigas de `localStorage` e rehidrata as stores.
 */
export async function runSafeLocalStorageToDatabaseMigration(
  repo: ZincRepository,
  options?: SafeMigrationOptions
): Promise<SafeMigrationResult> {
  await repo.init();

  const legacyEntries = collectLegacyLocalStorageEntries();
  const writer = createDatabaseWriter(repo);

  if (legacyEntries.size === 0) {
    const existingSnapshots = await repo.listModuleStates();
    const cacheMap = snapshotsToMap(existingSnapshots);
    activateDatabaseRuntime(writer, cacheMap);
    rehydrateAllRegisteredStores();
    return {
      ok: true,
      hadLegacyData: false,
      migratedKeys: 0,
      skippedUnchangedKeys: 0,
      clearedLegacyKeys: 0,
      rolledBack: false,
      mismatches: [],
    };
  }

  // 1. Backup de segurança obrigatório ANTES de iniciar qualquer escrita no banco
  let backupFilePath: string | undefined;
  if (repo.createSafetySnapshotFile) {
    const snapRes = await repo.createSafetySnapshotFile('pre-migracao-localstorage');
    if (!snapRes.ok) {
      reportStorageError(
        STORAGE_KEYS.backup,
        snapRes.error || 'Falha ao criar snapshot de segurança SQLite antes da migração.'
      );
      return {
        ok: false,
        hadLegacyData: true,
        migratedKeys: 0,
        skippedUnchangedKeys: 0,
        clearedLegacyKeys: 0,
        rolledBack: false,
        mismatches: ['Snapshot SQLite pré-migração falhou'],
        error: snapRes.error || 'Não foi possível criar backup SQLite pré-migração.',
      };
    }
    backupFilePath = snapRes.filePath;
  }

  if (options?.onPreMigrationBackup) {
    const parsedMap: Record<string, unknown> = {};
    for (const [k, raw] of legacyEntries.entries()) {
      try {
        parsedMap[k] = JSON.parse(raw);
      } catch {
        parsedMap[k] = raw;
      }
    }
    const zipBackupRes = await options.onPreMigrationBackup(parsedMap);
    if (!zipBackupRes.ok) {
      return {
        ok: false,
        hadLegacyData: true,
        migratedKeys: 0,
        skippedUnchangedKeys: 0,
        clearedLegacyKeys: 0,
        rolledBack: false,
        backupFilePath,
        mismatches: ['Backup ZIP pré-migração falhou'],
        error: zipBackupRes.error || 'Não foi possível gerar backup ZIP pré-migração.',
      };
    }
  }

  const antesMetrics = await computeModuleParityMetrics(legacyEntries);
  const existingBeforeMigration = await repo.listModuleStates();
  const existingByKey = new Map(existingBeforeMigration.map((s) => [s.storageKey, s]));
  const writtenNewKeys: string[] = [];

  await repo.recordMigrationAudit?.({
    migration_key: 'localstorage_to_sqlite_v3',
    status: 'started',
    parity_ok: false,
    backup_path: backupFilePath ?? null,
    summary_json: JSON.stringify({
      totalKeys: antesMetrics.totalKeys,
      totalRecords: antesMetrics.totalRecords,
    }),
  });

  let migratedKeys = 0;
  let skippedUnchangedKeys = 0;

  try {
    for (const key of ZINC_MIGRATABLE_KEYS) {
      const raw = legacyEntries.get(key);
      if (raw === undefined) continue;

      const metric = antesMetrics.perKey[key];
      const existing = existingByKey.get(key);
      if (
        existing &&
        existing.checksumSha256 === metric.sha256 &&
        existing.recordCount === metric.count
      ) {
        skippedUnchangedKeys += 1;
        continue;
      }

      let parsed: unknown = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new Error(`JSON inválido ao migrar módulo ${key}`);
      }

      const relationalSync = extractRelationalBatchesForModule(key, parsed);
      await repo.saveModuleState({
        storageKey: key,
        moduleLabel: getStorageModuleLabel(key),
        payloadJson: raw,
        recordCount: metric.count,
        checksumSha256: metric.sha256,
        schemaVersion: APP_SCHEMA_VERSION,
        migratedFrom: 'localStorage',
        relationalSync,
      });

      if (!existing) {
        writtenNewKeys.push(key);
      }
      migratedKeys += 1;
    }

    const persistedList = await repo.listModuleStates();
    const persistedForLegacyKeys = new Map<string, string>();
    for (const snap of persistedList) {
      if (legacyEntries.has(snap.storageKey)) {
        persistedForLegacyKeys.set(snap.storageKey, snap.payloadJson);
      }
    }

    const depoisMetrics = await computeModuleParityMetrics(persistedForLegacyKeys);
    if (options?.injectParityMismatchForTest) {
      depoisMetrics.locacoesTotalCents += 1;
      depoisMetrics.totalRecords = Math.max(0, depoisMetrics.totalRecords - 1);
    }

    const parity = verifyMigrationParity(antesMetrics, depoisMetrics);
    if (!parity.ok) {
      // Rollback automático obrigatório!
      if (repo.restoreSafetySnapshotFile && backupFilePath) {
        await repo.restoreSafetySnapshotFile(backupFilePath);
      } else {
        for (const k of writtenNewKeys) {
          await repo.deleteModuleState(k);
        }
      }
      await repo.recordMigrationAudit?.({
        migration_key: 'localstorage_to_sqlite_v3',
        status: 'rolled_back',
        parity_ok: false,
        backup_path: backupFilePath ?? null,
        summary_json: JSON.stringify({ mismatches: parity.mismatches }),
      });
      reportStorageError(
        STORAGE_KEYS.acesso,
        `Migração SQLite revertida automaticamente por divergência de paridade (${parity.mismatches[0] ?? 'erro'}). Seus dados no armazenamento anterior foram preservados.`
      );
      return {
        ok: false,
        hadLegacyData: true,
        migratedKeys,
        skippedUnchangedKeys,
        clearedLegacyKeys: 0,
        rolledBack: true,
        backupFilePath,
        mismatches: parity.mismatches,
        antes: antesMetrics,
        depois: depoisMetrics,
        error: `Divergência de paridade detectada; rollback executado (${parity.mismatches.join('; ')}).`,
      };
    }

    await repo.recordMigrationAudit?.({
      migration_key: 'localstorage_to_sqlite_v3',
      status: 'verified',
      parity_ok: true,
      backup_path: backupFilePath ?? null,
      summary_json: JSON.stringify({
        totalKeys: depoisMetrics.totalKeys,
        totalRecords: depoisMetrics.totalRecords,
        locacoesTotalCents: depoisMetrics.locacoesTotalCents,
        pdvTotalCents: depoisMetrics.pdvTotalCents,
        financePayablesCents: depoisMetrics.financePayablesCents,
        financeReceivablesCents: depoisMetrics.financeReceivablesCents,
      }),
    });

    const fullDbCache = snapshotsToMap(persistedList);
    activateDatabaseRuntime(writer, fullDbCache);

    let clearedLegacyKeys = 0;
    if (!options?.keepLegacyKeys && canUseLocalStorage()) {
      for (const key of legacyEntries.keys()) {
        try {
          globalThis.localStorage.removeItem(key);
          clearedLegacyKeys += 1;
        } catch {
          // Melhor esforço ao limpar chave legada
        }
      }
      try {
        globalThis.localStorage.setItem(
          SQLITE_MIGRATION_RECEIPT_KEY,
          JSON.stringify({
            migratedAtIso: new Date().toISOString(),
            schemaVersion: APP_SCHEMA_VERSION,
            mode: repo.mode,
            totalKeys: depoisMetrics.totalKeys,
            totalRecords: depoisMetrics.totalRecords,
            backupFilePath: backupFilePath ?? null,
          })
        );
      } catch {
        // Opcional gravar recibo leve no localStorage
      }
    }

    rehydrateAllRegisteredStores();

    return {
      ok: true,
      hadLegacyData: true,
      migratedKeys,
      skippedUnchangedKeys,
      clearedLegacyKeys,
      rolledBack: false,
      backupFilePath,
      mismatches: [],
      antes: antesMetrics,
      depois: depoisMetrics,
    };
  } catch (err) {
    if (repo.restoreSafetySnapshotFile && backupFilePath) {
      await repo.restoreSafetySnapshotFile(backupFilePath).catch(() => {});
    } else {
      for (const k of writtenNewKeys) {
        await repo.deleteModuleState(k).catch(() => {});
      }
    }
    const message = err instanceof Error ? err.message : String(err);
    await repo
      .recordMigrationAudit?.({
        migration_key: 'localstorage_to_sqlite_v3',
        status: 'rolled_back',
        parity_ok: false,
        backup_path: backupFilePath ?? null,
        summary_json: JSON.stringify({ error: message }),
      })
      .catch(() => {});
    reportStorageError(
      STORAGE_KEYS.acesso,
      `Falha na migração para SQLite (rollback executado): ${message}`
    );
    return {
      ok: false,
      hadLegacyData: true,
      migratedKeys,
      skippedUnchangedKeys,
      clearedLegacyKeys: 0,
      rolledBack: true,
      backupFilePath,
      mismatches: [message],
      antes: antesMetrics,
      error: message,
    };
  }
}
