import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabaseManager } from '../electron/sqliteBridge';
import { SecretsVaultManager } from '../electron/secretsVault';
import {
  runSafeLocalStorageToDatabaseMigration,
  SQLITE_MIGRATION_RECEIPT_KEY,
} from '../src/data/sqliteMigrationEngine';
import {
  activateDatabaseRuntime,
  deactivateDatabaseRuntimeForTest,
  flushDatabaseWrites,
  getDatabaseCacheEntry,
  isDatabaseRuntimeActive,
  safeReadJson,
  safeWriteJson,
} from '../src/shared/storage/safeLocalStorage';
import type { ZincRepository } from '../src/data/types';
import { APP_TABLES } from '../src/data/schema';
import { APP_SCHEMA_VERSION } from '../src/version';

// Mock simples para simular Electron safeStorage em testes Node
function createMockSafeStorage(available = true) {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (plain: string) => Buffer.from(`ENC:${Buffer.from(plain, 'utf8').toString('base64')}`, 'utf8'),
    decryptString: (enc: Buffer) => {
      const str = enc.toString('utf8');
      if (!str.startsWith('ENC:')) throw new Error('Cifra inválida');
      return Buffer.from(str.slice(4), 'base64').toString('utf8');
    },
  };
}

// Adaptador que expõe SqliteDatabaseManager diretamente como ZincRepository em testes
function createSqliteTestRepo(manager: SqliteDatabaseManager): ZincRepository {
  return {
    mode: 'desktop',
    engineLabel: 'better-sqlite3 (desktop)',
    init: async () => {
      manager.init();
    },
    getSchemaVersion: async () => manager.getSchemaVersion(),
    getTableNames: () => APP_TABLES,
    create: async (table, input) => manager.create(table, input),
    getById: async (table, id, inc) => manager.getById(table, id, inc),
    list: async (table, opt) => manager.list(table, opt),
    update: async (table, id, patch, actor) => manager.update(table, id, patch, actor),
    softDelete: async (table, id, actor) => manager.softDelete(table, id, actor),
    hardDeleteForTest: async (table, id) => manager.hardDeleteForTest(table, id),
    nextFriendlyNumber: async (p, y) => manager.nextFriendlyNumber(p, y),
    runSelfTest: async () => manager.runSelfTest(),
    clearDemoRecords: async () => manager.clearDemoRecords(),
    saveModuleState: async (input) => manager.saveModuleState(input),
    getModuleState: async (key) => manager.getModuleState(key),
    listModuleStates: async () => manager.listModuleStates(),
    deleteModuleState: async (key) => manager.deleteModuleState(key),
    createSafetySnapshotFile: async (label) => manager.createSafetySnapshotFile(label),
    restoreSafetySnapshotFile: async (filePath) => manager.restoreSafetySnapshotFile(filePath),
    recordMigrationAudit: async (entry) => manager.recordMigrationAudit(entry),
  };
}

function createMemoryStorage(initial?: Record<string, string>): Storage {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

describe('Harden Security, Offline Base & SQLite Migration (Prompt 24 / Etapa 0)', () => {
  const tempDirs: string[] = [];

  beforeEach(() => {
    deactivateDatabaseRuntimeForTest();
    globalThis.localStorage = createMemoryStorage();
  });

  afterEach(() => {
    deactivateDatabaseRuntimeForTest();
    if (globalThis.localStorage) {
      globalThis.localStorage.clear();
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function createTempDir(prefix = 'zinc-sec-'): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  // 1. SecretsVaultManager & safeStorage Fail-Closed
  describe('SecretsVaultManager (Cofre Criptografado do SO)', () => {
    it('grava segredo cifrado com safeStorage, nunca armazena texto puro em disco e mascara na resposta', () => {
      const userDataDir = createTempDir('zinc-vault-');
      const vaultPath = path.join(userDataDir, 'secrets.enc.json');
      const mockSafe = createMockSafeStorage(true);
      const vault = new SecretsVaultManager(vaultPath, mockSafe);

      const saveRes = vault.setSecret('github_update_token', 'ghp_super_secret_pat_token_12345');
      expect(saveRes.ok).toBe(true);
      expect(saveRes.hasSecret).toBe(true);
      expect(saveRes.maskedHint).toBe('ghp_••••••••2345');

      expect(fs.existsSync(vaultPath)).toBe(true);
      const fileRaw = fs.readFileSync(vaultPath, 'utf8');
      expect(fileRaw).not.toContain('ghp_super_secret_pat_token_12345');
      expect(fileRaw).toContain('"ciphertextBase64"');

      // Status público nunca vaza o texto puro
      const status = vault.getSecretStatus('github_update_token');
      expect(status.hasSecret).toBe(true);
      expect(status.maskedHint).toBe('ghp_••••••••2345');

      // Processo principal pode recuperar o token para requisições HTTPS
      const rawSecret = vault.getSecretForMainProcess('github_update_token');
      expect(rawSecret).toBe('ghp_super_secret_pat_token_12345');

      // Exclusão limpa o arquivo
      const delRes = vault.deleteSecret('github_update_token');
      expect(delRes.hasSecret).toBe(false);
      expect(vault.getSecretForMainProcess('github_update_token')).toBeNull();
    });

    it('opera fail-closed: recusa gravação caso criptografia de SO não esteja disponível', () => {
      const userDataDir = createTempDir('zinc-vault-fail-');
      const vaultPath = path.join(userDataDir, 'secrets.enc.json');
      const unavailableSafe = createMockSafeStorage(false);
      const vault = new SecretsVaultManager(vaultPath, unavailableSafe);

      const saveRes = vault.setSecret('github_update_token', 'token_teste');
      expect(saveRes.ok).toBe(false);
      expect(saveRes.error).toContain('Cofre seguro do sistema operacional indisponível');

      expect(fs.existsSync(vaultPath)).toBe(false);
    });
  });

  // 2. Offline Fonts & CSP & Sender Authorization
  describe('Auditoria de Fontes Offline, CSP e Verificação de Remetente', () => {
    it('index.html não faz nenhuma chamada a fonts.googleapis.com ou fonts.gstatic.com', () => {
      const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
      expect(html).not.toContain('fonts.googleapis.com');
      expect(html).not.toContain('fonts.gstatic.com');
    });

    it('CSP em electron/main.ts restringe font-src a self data: sem Google Fonts', () => {
      const mainTs = fs.readFileSync(path.resolve(process.cwd(), 'electron/main.ts'), 'utf8');
      expect(mainTs).toContain("font-src 'self' data:");
      expect(mainTs).not.toContain("font-src 'self' data: https://fonts.gstatic.com");
      expect(mainTs).not.toContain('https://fonts.googleapis.com');
    });

    it('src/main.tsx importa pacotes locais @fontsource/* completos', () => {
      const mainTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf8');
      expect(mainTsx).toContain('@fontsource/plus-jakarta-sans');
      expect(mainTsx).toContain('@fontsource/playfair-display');
      expect(mainTsx).toContain('@fontsource/jetbrains-mono');
      expect(mainTsx).toContain('@fontsource/great-vibes');
    });

    it('electron/main.ts implementa assertAuthorizedSender protegendo IPC contra janelas espúrias', () => {
      const mainTs = fs.readFileSync(path.resolve(process.cwd(), 'electron/main.ts'), 'utf8');
      expect(mainTs).toContain('assertAuthorizedSender');
      expect(mainTs).toContain('origem IPC não autorizada');
    });
  });

  // 3. SQLite Database Manager Migration #003 & Snapshots
  describe('SqliteDatabaseManager & Migração #003', () => {
    it('aplica migração #003 criando module_snapshots e locadecora_migrations_audit com integridade', async () => {
      const dbPath = path.join(createTempDir('zinc-db-'), 'locadecora.sqlite');
      const manager = new SqliteDatabaseManager(dbPath);
      try {
        manager.init();
        expect(manager.getSchemaVersion()).toBe(APP_SCHEMA_VERSION);
        expect(APP_SCHEMA_VERSION).toBe(3);

        // Salva snapshot de módulo e sincroniza relacional
        const snapshot = manager.saveModuleState({
          storageKey: 'locadecora_clientes_v1',
          moduleLabel: 'Clientes',
          payloadJson: JSON.stringify([{ id: 'cli-001', nome: 'Empresa Teste', codigo: 'CLI-001' }]),
          recordCount: 1,
          checksumSha256: 'abc123sha256',
          schemaVersion: 3,
          migratedFrom: 'localStorage',
          relationalSync: [
            {
              table: 'clientes',
              rows: [
                {
                  id: 'cli-001',
                  numero: 'CLI-001',
                  criado_por: 'migracao_teste',
                  demonstracao: false,
                  dados: { nome: 'Empresa Teste' },
                },
              ],
            },
          ],
        });

        expect(snapshot.storageKey).toBe('locadecora_clientes_v1');
        expect(snapshot.recordCount).toBe(1);

        const foundSnapshot = manager.getModuleState('locadecora_clientes_v1');
        expect(foundSnapshot?.checksumSha256).toBe('abc123sha256');

        const relCliente = manager.getById('clientes', 'cli-001');
        expect(relCliente?.dados.nome).toBe('Empresa Teste');

        // Criação de backup pré-migração
        const snapRes = await manager.createSafetySnapshotFile('teste-seguranca');
        expect(snapRes.ok).toBe(true);
        expect(snapRes.filePath).toBeTruthy();
        expect(fs.existsSync(snapRes.filePath!)).toBe(true);

        // Bloqueio de path traversal em restoreSafetySnapshotFile
        const invalidRestore = await manager.restoreSafetySnapshotFile('../../etc/passwd');
        expect(invalidRestore.ok).toBe(false);
        expect(invalidRestore.error).toContain('Caminho de snapshot fora da área segura');
      } finally {
        manager.close();
      }
    });
  });

  // 4. End-to-End Migration com Paridade Total Antes × Depois e Rollback
  describe('runSafeLocalStorageToDatabaseMigration (Etapa 0)', () => {
    it('migra dados legados do localStorage para SQLite com 100% de paridade e limpa chaves antigas', async () => {
      const dbPath = path.join(createTempDir('zinc-mig-'), 'locadecora.sqlite');
      const manager = new SqliteDatabaseManager(dbPath);
      const repo = createSqliteTestRepo(manager);

      // Popula dados legados no localStorage
      globalThis.localStorage.setItem(
        'locadecora_clientes_v1',
        JSON.stringify([
          { id: 'cli-1', codigo: 'CLI-001', nome: 'Cliente 1', totalGastoCents: 150000 },
          { id: 'cli-2', codigo: 'CLI-002', nome: 'Cliente 2', totalGastoCents: 250000 },
        ])
      );
      globalThis.localStorage.setItem(
        'locadecora_catalogo_v1',
        JSON.stringify({
          categories: [{ id: 'cat-1', nome: 'Louças' }],
          items: [
            { id: 'prd-1', codigo: 'PRD-001', nome: 'Prato Raso', estoqueTotal: 50, custoCompraCents: 1000 },
            { id: 'prd-2', codigo: 'PRD-002', nome: 'Taça Cristal', estoqueTotal: 30, custoCompraCents: 1500 },
          ],
        })
      );
      globalThis.localStorage.setItem(
        'locadecora_locacoes_v1',
        JSON.stringify([
          { id: 'loc-1', numero: 'LOC-2026-001', totalCents: 45000, valorPagoCents: 20000, itens: [] },
        ])
      );
      globalThis.localStorage.setItem(
        'locadecora_pdv_v1',
        JSON.stringify({
          register: { id: 'reg-1', saldoAberturaCents: 10000 },
          sales: [{ id: 'pdv-1', numero: 'PDV-2026-001', totalCents: 8500 }],
        })
      );
      globalThis.localStorage.setItem(
        'locadecora_financeiro_v1',
        JSON.stringify({
          accounts: [{ id: 'acc-1', nome: 'Banco' }],
          payables: [{ id: 'pag-1', valorCents: 12000 }],
          manualReceivables: [{ id: 'rec-1', valorCents: 7500 }],
        })
      );

      try {
        const result = await runSafeLocalStorageToDatabaseMigration(repo);
        if (!result.ok) {
          console.error('MIGRATION FAILED:', result.error, result.mismatches);
        }
        expect(result.ok).toBe(true);
        expect(result.hadLegacyData).toBe(true);
        expect(result.rolledBack).toBe(false);
        expect(result.mismatches).toEqual([]);
        expect(result.migratedKeys).toBe(5);
        expect(result.clearedLegacyKeys).toBe(5);

        // Verifica métricas de paridade
        expect(result.depois?.clientesCount).toBe(2);
        expect(result.depois?.produtosCount).toBe(2);
        expect(result.depois?.totalEstoqueUnidades).toBe(80);
        expect(result.depois?.locacoesTotalCents).toBe(45000);
        expect(result.depois?.locacoesPagoCents).toBe(20000);
        expect(result.depois?.pdvTotalCents).toBe(8500);
        expect(result.depois?.financePayablesCents).toBe(12000);
        expect(result.depois?.financeReceivablesCents).toBe(7500);

        // Chaves de negócio foram removidas do localStorage e recibo leve foi gravado
        expect(globalThis.localStorage.getItem('locadecora_clientes_v1')).toBeNull();
        expect(globalThis.localStorage.getItem('locadecora_locacoes_v1')).toBeNull();
        expect(globalThis.localStorage.getItem(SQLITE_MIGRATION_RECEIPT_KEY)).toBeTruthy();

        // O runtime de banco está ativo
        expect(isDatabaseRuntimeActive()).toBe(true);
        const cachedClients = getDatabaseCacheEntry('locadecora_clientes_v1');
        expect(cachedClients).toContain('Cliente 1');

        // Re-execução da migração é 100% idempotente (sem dados legados a migrar)
        const reRun = await runSafeLocalStorageToDatabaseMigration(repo);
        expect(reRun.ok).toBe(true);
        expect(reRun.hadLegacyData).toBe(false);
        expect(reRun.migratedKeys).toBe(0);
      } finally {
        manager.close();
      }
    });

    it('executa rollback automático quando há divergência de paridade e mantém o localStorage intacto', async () => {
      const dbPath = path.join(createTempDir('zinc-rollback-'), 'locadecora.sqlite');
      const manager = new SqliteDatabaseManager(dbPath);
      const repo = createSqliteTestRepo(manager);

      const originalRentals = JSON.stringify([
        { id: 'loc-1', numero: 'LOC-2026-001', totalCents: 99000, valorPagoCents: 50000, itens: [] },
      ]);
      globalThis.localStorage.setItem('locadecora_locacoes_v1', originalRentals);

      try {
        const failResult = await runSafeLocalStorageToDatabaseMigration(repo, {
          injectParityMismatchForTest: true,
        });

        expect(failResult.ok).toBe(false);
        expect(failResult.rolledBack).toBe(true);
        expect(failResult.mismatches.length).toBeGreaterThan(0);

        // O localStorage NÃO foi apagado nem corrompido!
        expect(globalThis.localStorage.getItem('locadecora_locacoes_v1')).toBe(originalRentals);
      } finally {
        manager.close();
      }
    });

    it('quando o runtime de banco está ativo, safeWriteJson atualiza cache e fila de banco sem tocar no localStorage', async () => {
      let writtenToDbKey: string | null = null;
      let writtenToDbPayload: string | null = null;

      activateDatabaseRuntime(async (key, val) => {
        writtenToDbKey = key;
        writtenToDbPayload = val;
      });

      expect(isDatabaseRuntimeActive()).toBe(true);

      const ok = safeWriteJson('locadecora_clientes_v1', [{ id: 'cli-novo', nome: 'Cliente Runtime' }]);
      expect(ok).toBe(true);

      // Não gravou em localStorage
      expect(globalThis.localStorage.getItem('locadecora_clientes_v1')).toBeNull();

      // Gravou no cache em memória
      const readRes = safeReadJson<Array<{ id: string; nome: string }>>('locadecora_clientes_v1');
      expect(readRes.status).toBe('ok');
      if (readRes.status === 'ok') {
        expect(readRes.value[0].nome).toBe('Cliente Runtime');
      }

      await flushDatabaseWrites();
      expect(writtenToDbKey).toBe('locadecora_clientes_v1');
      expect(writtenToDbPayload).toContain('Cliente Runtime');
    });
  });

  // 5. Regressões de Hardening (Linux latest-linux.yml, limpeza relacional, offline e IPC)
  describe('Regressões Pré-Auditoria (Updater Linux, Limpeza Relacional, Offline e IPC)', () => {
    it('extrai SHA-512 de latest-linux.yml e latest.yml do electron-builder com fallback seguro', async () => {
      const { extractSha512FromBuilderYml } = await import('../src/shared/utils/semver');

      const linuxYml = [
        'version: 1.30.9',
        'files:',
        '  - url: zinc-decor-festas_1.30.9_amd64.deb',
        '    sha512: ABCD1234EFGH5678IJKL9012MNOP3456QRST7890UVWX1234==',
        '    size: 76200000',
        'path: zinc-decor-festas_1.30.9_amd64.deb',
        'sha512: ABCD1234EFGH5678IJKL9012MNOP3456QRST7890UVWX1234==',
      ].join('\n');

      expect(extractSha512FromBuilderYml(linuxYml, 'zinc-decor-festas_1.30.9_amd64.deb')).toBe(
        'ABCD1234EFGH5678IJKL9012MNOP3456QRST7890UVWX1234=='
      );
      expect(extractSha512FromBuilderYml(linuxYml)).toBe(
        'ABCD1234EFGH5678IJKL9012MNOP3456QRST7890UVWX1234=='
      );
      expect(extractSha512FromBuilderYml('')).toBeUndefined();
    });

    it('marca IDs demo de fábrica no extrator relacional e limpa todos no SQLite preservando registros reais', async () => {
      const { extractRelationalBatchesForModule } = await import('../src/data/relationalExtractor');
      const dbPath = path.join(createTempDir('zinc-demo-rel-'), 'locadecora.sqlite');
      const manager = new SqliteDatabaseManager(dbPath);

      try {
        manager.init();
        const quotesPayload = [
          { id: 'orc-1', numero: 'ORC-2026-0001', totalCents: 12000 },
          { id: 'orc-real-1', numero: 'ORC-2026-0099', totalCents: 85000 },
        ];
        const batches = extractRelationalBatchesForModule('locadecora_orcamentos_v1', quotesPayload);
        expect(batches).toHaveLength(1);
        expect(batches[0].rows.find((r) => r.id === 'orc-1')?.demonstracao).toBe(true);
        expect(batches[0].rows.find((r) => r.id === 'orc-real-1')?.demonstracao).toBe(false);

        manager.saveModuleState({
          storageKey: 'locadecora_orcamentos_v1',
          moduleLabel: 'Orçamentos',
          payloadJson: JSON.stringify(quotesPayload),
          recordCount: 2,
          checksumSha256: '0123456789abcdef0123456789abcdef',
          schemaVersion: APP_SCHEMA_VERSION,
          migratedFrom: 'localStorage',
          relationalSync: batches,
        });

        // Simula também registro legado sem flag demonstracao = 1
        manager.saveModuleState({
          storageKey: 'locadecora_financeiro_v1',
          moduleLabel: 'Financeiro',
          payloadJson: JSON.stringify({ payables: [{ id: 'pag-001', valorCents: 5000 }] }),
          recordCount: 1,
          checksumSha256: 'fedcba9876543210fedcba9876543210',
          schemaVersion: APP_SCHEMA_VERSION,
          migratedFrom: 'localStorage',
          relationalSync: [
            {
              table: 'lancamentos',
              rows: [
                {
                  id: 'pag:pag-001',
                  demonstracao: false,
                  dados: { valorCents: 5000 },
                },
                {
                  id: 'pag:pag-real-1',
                  demonstracao: false,
                  dados: { valorCents: 9900 },
                },
              ],
            },
          ],
        });

        const removed = manager.clearDemoRecords();
        expect(removed).toBeGreaterThanOrEqual(2);
        expect(manager.getById('orcamentos', 'orc-1')).toBeNull();
        expect(manager.getById('orcamentos', 'orc-real-1')?.dados.totalCents).toBe(85000);
        expect(manager.getById('lancamentos', 'pag:pag-001')).toBeNull();
        expect(manager.getById('lancamentos', 'pag:pag-real-1')?.dados.valorCents).toBe(9900);
      } finally {
        manager.close();
      }
    });

    it('checkForUpdates respeita modo offline no Desktop IPC sem disparar erro ruidoso', async () => {
      const { useBackupStore } = await import('../src/modules/backup/backupStore');
      const prevNavigator = globalThis.navigator;
      const prevWindow = (globalThis as unknown as { window?: unknown }).window;
      let ipcCalled = false;

      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { onLine: false, userAgent: 'Linux' },
      });
      (globalThis as unknown as { window: unknown }).window = {
        zincDesktop: {
          isDesktop: true,
          checkDesktopUpdate: async () => {
            ipcCalled = true;
            return { status: 'error', currentVersion: '1.30.8', message: 'Network error' };
          },
        },
      };

      try {
        const res = await useBackupStore.getState().checkForUpdates();
        expect(res.status).toBe('offline');
        expect(ipcCalled).toBe(false);
      } finally {
        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          value: prevNavigator,
        });
        (globalThis as unknown as { window: unknown }).window = prevWindow;
      }
    });

    it('electron/main.ts usa assertAuthorizedSender de forma uniforme em handlers protegidos', () => {
      const mainTs = fs.readFileSync(path.resolve(process.cwd(), 'electron/main.ts'), 'utf8');
      const inlineCheckMatches = mainTs.match(/event\.sender !== mainWindow\?\.webContents/g) ?? [];
      expect(inlineCheckMatches.length).toBe(0);
      expect(mainTs).toContain('latest-linux.yml');
      expect(mainTs).toContain('Accept = \'application/octet-stream\'');
    });
  });
});

