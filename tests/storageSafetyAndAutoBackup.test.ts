import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearCorruptedKeyFlag,
  dismissStorageAlert,
  getStorageAlerts,
  getStorageModuleLabel,
  isKeyCorrupted,
  markKeyCorrupted,
  reportStorageError,
  resetStorageAlertsForTest,
  safeReadJson,
  safeWriteJson,
} from '../src/shared/storage/safeLocalStorage';
import { setRestoreWriteLock } from '../src/modules/backup/restoreLock';
import { buildBackupZipBytes } from '../src/modules/backup/backupCryptoAndZip';
import {
  shouldRunDailyAutoBackup,
  useBackupStore,
} from '../src/modules/backup/backupStore';
import { StorageHealthBanner } from '../src/components/layout/StorageHealthBanner';
import { APP_SCHEMA_VERSION, PRODUCT_VERSION } from '../src/version';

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

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return Buffer.from(binary, 'binary').toString('base64');
}

describe('Segurança de salvamento, corrupção e backup automático (Tarefa 4)', () => {
  const originalLocalStorage = globalThis.localStorage;
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    setRestoreWriteLock(false);
    resetStorageAlertsForTest();
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    setRestoreWriteLock(false);
    resetStorageAlertsForTest();
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  it('emite alerta visível quando localStorage falha (QuotaExceededError) e limpa ao salvar com sucesso', () => {
    const quotaError = Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' });
    const spy = vi.spyOn(globalThis.localStorage, 'setItem').mockImplementationOnce(() => {
      throw quotaError;
    });

    const okFail = safeWriteJson('locadecora_clientes_v1', [{ id: 'cli-1' }]);
    expect(okFail).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);

    const alertsAfterFail = getStorageAlerts();
    expect(alertsAfterFail).toHaveLength(1);
    expect(alertsAfterFail[0].kind).toBe('save_failed');
    expect(alertsAfterFail[0].key).toBe('locadecora_clientes_v1');
    expect(alertsAfterFail[0].message).toMatch(/espaço/i);

    // Usuário consegue dispensar manualmente alerta de save_failed
    dismissStorageAlert(alertsAfterFail[0].id);
    expect(getStorageAlerts()).toHaveLength(0);

    // Registra novamente e confirma que gravação bem-sucedida limpa o alerta automaticamente
    vi.spyOn(globalThis.localStorage, 'setItem').mockImplementationOnce(() => {
      throw quotaError;
    });
    expect(safeWriteJson('locadecora_clientes_v1', [{ id: 'cli-2' }])).toBe(false);
    expect(getStorageAlerts()).toHaveLength(1);

    expect(safeWriteJson('locadecora_clientes_v1', [{ id: 'cli-2' }])).toBe(true);
    expect(getStorageAlerts()).toHaveLength(0);
    expect(JSON.parse(globalThis.localStorage.getItem('locadecora_clientes_v1') || '[]')).toEqual([
      { id: 'cli-2' },
    ]);
  });

  it('preserva conteúdo corrompido intacto, bloqueia sobrescrita e impede dispensar alerta de corrupção', () => {
    const brokenRaw = '{dados-quebrados';
    globalThis.localStorage.setItem('locadecora_locacoes_v1', brokenRaw);

    const read = safeReadJson('locadecora_locacoes_v1', (v): v is unknown[] => Array.isArray(v));
    expect(read.status).toBe('corrupted');
    expect(isKeyCorrupted('locadecora_locacoes_v1')).toBe(true);
    expect(globalThis.localStorage.getItem('locadecora_locacoes_v1')).toBe(brokenRaw);

    const alerts = getStorageAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].kind).toBe('corrupted');

    // Não permite dispensar alerta de corrupção
    dismissStorageAlert(alerts[0].id);
    expect(getStorageAlerts()).toHaveLength(1);

    // Bloqueia sobrescrita para preservar o original
    const writeBlocked = safeWriteJson('locadecora_locacoes_v1', [{ id: 'loc-nova' }]);
    expect(writeBlocked).toBe(false);
    expect(globalThis.localStorage.getItem('locadecora_locacoes_v1')).toBe(brokenRaw);

    // Ao restaurar backup, clearCorruptedKeyFlag libera a chave
    clearCorruptedKeyFlag('locadecora_locacoes_v1');
    expect(isKeyCorrupted('locadecora_locacoes_v1')).toBe(false);
    expect(getStorageAlerts()).toHaveLength(0);
    expect(safeWriteJson('locadecora_locacoes_v1', [{ id: 'loc-restaurada' }])).toBe(true);
  });

  it('usa nomes exatos das chaves locadecora_calculadora_v1 e locadecora_locacao_avancada_v1 nos rótulos', () => {
    expect(getStorageModuleLabel('locadecora_calculadora_v1')).toBe('Calculadora');
    expect(getStorageModuleLabel('locadecora_locacao_avancada_v1')).toBe('Locações Avançadas');
  });

  it('stores com JSON corrompido carregam vazias (sem dados de demonstração) e preservam o original', async () => {
    const brokenPayload = '{"quebrado": true,';
    const corruptedKeys = [
      'locadecora_locacoes_v1',
      'locadecora_clientes_v1',
      'locadecora_orcamentos_v1',
      'locadecora_financeiro_v1',
      'locadecora_acesso_v1',
      'locadecora_catalogo_v1',
      'locadecora_estoque_v1',
    ];
    for (const key of corruptedKeys) {
      globalThis.localStorage.setItem(key, brokenPayload);
    }
    globalThis.localStorage.setItem('locadecora_vitrine_v1', brokenPayload);

    vi.resetModules();
    const { useRentalsStore } = await import('../src/modules/locacao/rentalsStore');
    const { useCustomersStore } = await import('../src/modules/clientes/customersStore');
    const { useQuotesStore } = await import('../src/modules/orcamentos/quotesStore');
    const { useFinanceStore } = await import('../src/modules/financeiro/financeStore');
    const { useAccessStore } = await import('../src/modules/acesso/accessStore');
    const { useCatalogStore } = await import('../src/modules/catalogo/catalogStore');
    const { useStockStore } = await import('../src/modules/estoque/stockStore');
    const { useVitrineStore } = await import('../src/modules/vitrine/vitrineStore');

    expect(useRentalsStore.getState().rentals).toEqual([]);
    expect(useCustomersStore.getState().customers).toEqual([]);
    expect(useQuotesStore.getState().quotes).toEqual([]);
    expect(useFinanceStore.getState().payables).toEqual([]);
    expect(useFinanceStore.getState().manualReceivables).toEqual([]);
    expect(useAccessStore.getState().users).toEqual([]);
    expect(useAccessStore.getState().currentUserId).toBe('');
    expect(useAccessStore.getState().templates).toEqual([]);
    expect(useAccessStore.getState().auditLogs).toEqual([]);
    expect(useAccessStore.getState().trashItems).toEqual([]);
    expect(useCatalogStore.getState().items).toEqual([]);
    expect(useStockStore.getState().maintenanceOrders).toEqual([]);
    expect(useVitrineStore.getState().config.faqs).toEqual([]);
    expect(useVitrineStore.getState().config.linkTreeButtons).toEqual([]);

    for (const key of [...corruptedKeys, 'locadecora_vitrine_v1']) {
      expect(globalThis.localStorage.getItem(key)).toBe(brokenPayload);
    }
  });

  it('não apaga backups antigos silenciosamente quando localStorage está cheio ao criar novo backup', async () => {
    globalThis.localStorage.setItem('locadecora_clientes_v1', JSON.stringify([{ id: 'cli-real', nome: 'Maria' }]));
    useBackupStore.setState({
      backups: [],
      settings: {
        ...useBackupStore.getState().settings,
        extraFolderPath: '',
        maxKeepCount: 15,
      },
    });

    // Cria 4 backups reais válidos
    for (let i = 0; i < 4; i += 1) {
      const r = await useBackupStore.getState().createFullBackup({
        reason: 'manual',
        actorName: `Teste ${i}`,
      });
      expect(r.ok).toBe(true);
    }
    expect(useBackupStore.getState().backups).toHaveLength(4);
    const previousIds = useBackupStore.getState().backups.map((b) => b.id);

    // Simula cota cheia em todas as gravações seguintes
    const quotaError = Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
    vi.spyOn(globalThis.localStorage, 'setItem').mockImplementation(() => {
      throw quotaError;
    });

    const failed = await useBackupStore.getState().createFullBackup({
      reason: 'manual',
      actorName: 'Sem espaço',
    });

    expect(failed.ok).toBe(false);
    expect(failed.zipBytes).toBeDefined();
    expect(failed.zipBytes!.byteLength).toBeGreaterThan(0);
    expect(failed.error).toMatch(/nenhum backup antigo foi apagado/i);

    // Os 4 backups anteriores continuam intactos (não houve truncate para 3!)
    expect(useBackupStore.getState().backups.map((b) => b.id)).toEqual(previousIds);
    const persisted = JSON.parse(globalThis.localStorage.getItem('locadecora_backup_v1') || '{}') as {
      backups?: Array<{ id: string }>;
    };
    expect(persisted.backups?.map((b) => b.id)).toEqual(previousIds);
  });

  it('salva apenas metadados em localStorage quando grava .zip na pasta e restaura via readBackupFile', async () => {
    const savedFiles = new Map<string, string>();
    globalThis.localStorage.setItem(
      'locadecora_clientes_v1',
      JSON.stringify([{ id: 'cli-pasta', nome: 'Cliente da Pasta' }])
    );

    Object.defineProperty(globalThis, 'window', {
      value: {
        ldDesktop: {
          saveBackupToExtraFolder: vi.fn(
            async (input: { targetDirectory: string; fileName: string; zipBase64: string }) => {
              const savedPath = `${input.targetDirectory}/${input.fileName}`;
              savedFiles.set(savedPath, input.zipBase64);
              return { ok: true, savedPath };
            }
          ),
          readBackupFile: vi.fn(async (input: { filePath: string }) => {
            const zipBase64 = savedFiles.get(input.filePath);
            if (!zipBase64) return { ok: false, error: 'Não encontrado' };
            return { ok: true, zipBase64 };
          }),
        },
      },
      configurable: true,
      writable: true,
    });

    useBackupStore.setState({
      backups: [],
      settings: {
        ...useBackupStore.getState().settings,
        extraFolderPath: '/tmp/zinc-backups',
      },
    });

    const created = await useBackupStore.getState().createFullBackup({
      reason: 'manual',
      actorName: 'Admin',
    });
    expect(created.ok).toBe(true);
    expect(created.record?.storageMode).toBe('file');
    expect(created.record?.filePath).toContain('/tmp/zinc-backups/');
    expect(created.record?.payloadRaw).toBeUndefined();

    // Confirma que o localStorage guarda apenas metadados (sem payloadRaw gigante)
    const rawHistory = globalThis.localStorage.getItem('locadecora_backup_v1') || '';
    const parsedHistory = JSON.parse(rawHistory) as { backups: Array<Record<string, unknown>> };
    expect(parsedHistory.backups[0].storageMode).toBe('file');
    expect(parsedHistory.backups[0].payloadRaw).toBeUndefined();

    // Altera dados e restaura lendo o .zip da pasta
    globalThis.localStorage.setItem(
      'locadecora_clientes_v1',
      JSON.stringify([{ id: 'cli-depois', nome: 'Outro' }])
    );

    const readBytes = await useBackupStore.getState().readBackupZipBytesAsync(created.record!.id);
    expect(readBytes).not.toBeNull();
    expect(readBytes!.byteLength).toBeGreaterThan(0);

    const restored = await useBackupStore.getState().restoreBackup({
      backupId: created.record!.id,
      actorName: 'Admin',
    });
    expect(restored.ok).toBe(true);
    expect(JSON.parse(globalThis.localStorage.getItem('locadecora_clientes_v1') || '[]')).toEqual([
      { id: 'cli-pasta', nome: 'Cliente da Pasta' },
    ]);
  });

  it('mantém restauração compatível com backups antigos que possuem payloadRaw e limpa pasta padrão legada', async () => {
    const legacyState = {
      settings: {
        githubOwner: 'erasmojunioradm-coder',
        githubRepo: 'Zinc-Loca-es-',
        isPrivateRepo: false,
        tokenVaultHint: '',
        checkFrequency: 'startup',
        autoDailyBackup: false,
        autoBackupTime: '19:00',
        maxKeepCount: 15,
        extraFolderPath: 'Documentos/ZiNC Backups',
        lastBackupAtIso: null,
      },
      backups: [],
      skippedVersion: null,
      snoozedDateIso: null,
    };
    globalThis.localStorage.setItem('locadecora_backup_v1', JSON.stringify(legacyState));

    vi.resetModules();
    const { useBackupStore: reloaded } = await import('../src/modules/backup/backupStore');
    expect(reloaded.getState().settings.extraFolderPath).toBe('');

    globalThis.localStorage.setItem(
      'locadecora_clientes_v1',
      JSON.stringify([{ id: 'cli-legado', nome: 'Legado' }])
    );
    const createdLegacy = await reloaded.getState().createFullBackup({
      reason: 'manual',
      actorName: 'Admin',
    });
    expect(createdLegacy.ok).toBe(true);
    expect(createdLegacy.record?.storageMode).toBe('browser_legacy');
    expect(createdLegacy.record?.payloadRaw).toBeDefined();

    // Também verifica readBackupZipBytesAsync gerando ZIP válido para backup legado
    const legacyZip = await reloaded.getState().readBackupZipBytesAsync(createdLegacy.record!.id);
    expect(legacyZip).not.toBeNull();
    expect(bytesToBase64(legacyZip!)).toBe(
      bytesToBase64(
        buildBackupZipBytes({
          fileNameBase: createdLegacy.record!.fileName,
          envelopeJson: createdLegacy.record!.payloadRaw!,
          appVersion: PRODUCT_VERSION,
          schemaVersion: APP_SCHEMA_VERSION,
          createdAtIso: createdLegacy.record!.createdAtIso,
        })
      )
    );
  });

  it('quando locadecora_backup_v1 está corrompido, desativa backup automático, preserva original e ainda devolve zipBytes', async () => {
    const broken = '{backup-corrompido';
    globalThis.localStorage.setItem('locadecora_backup_v1', broken);

    vi.resetModules();
    const { useBackupStore: reloaded } = await import('../src/modules/backup/backupStore');
    expect(reloaded.getState().settings.autoDailyBackup).toBe(false);
    expect(globalThis.localStorage.getItem('locadecora_backup_v1')).toBe(broken);

    const attempt = await reloaded.getState().createFullBackup({
      reason: 'manual',
      actorName: 'Admin',
    });
    expect(attempt.ok).toBe(false);
    expect(attempt.zipBytes).toBeDefined();
    expect(attempt.error).toMatch(/corrompido/i);
    expect(globalThis.localStorage.getItem('locadecora_backup_v1')).toBe(broken);
  });

  it('shouldRunDailyAutoBackup respeita horário local, ativação e execução única por dia', () => {
    // Desativado nunca dispara
    expect(
      shouldRunDailyAutoBackup(
        { autoDailyBackup: false, autoBackupTime: '08:00', lastBackupAtIso: null },
        new Date(2026, 11, 21, 12, 0, 0)
      )
    ).toBe(false);

    // Horário inválido nunca dispara
    expect(
      shouldRunDailyAutoBackup(
        { autoDailyBackup: true, autoBackupTime: '25:99', lastBackupAtIso: null },
        new Date(2026, 11, 21, 23, 0, 0)
      )
    ).toBe(false);

    // Antes do horário não dispara
    expect(
      shouldRunDailyAutoBackup(
        { autoDailyBackup: true, autoBackupTime: '19:00', lastBackupAtIso: null },
        new Date(2026, 11, 21, 18, 59, 0)
      )
    ).toBe(false);

    // No horário exato sem backup hoje -> dispara
    expect(
      shouldRunDailyAutoBackup(
        { autoDailyBackup: true, autoBackupTime: '19:00', lastBackupAtIso: null },
        new Date(2026, 11, 21, 19, 0, 0)
      )
    ).toBe(true);

    // Já rodou hoje -> não dispara novamente
    expect(
      shouldRunDailyAutoBackup(
        {
          autoDailyBackup: true,
          autoBackupTime: '19:00',
          lastBackupAtIso: new Date(2026, 11, 21, 10, 15, 0).toISOString(),
        },
        new Date(2026, 11, 21, 20, 0, 0)
      )
    ).toBe(false);

    // Rodou ontem -> dispara hoje após o horário configurado
    expect(
      shouldRunDailyAutoBackup(
        {
          autoDailyBackup: true,
          autoBackupTime: '19:00',
          lastBackupAtIso: new Date(2026, 11, 20, 19, 5, 0).toISOString(),
        },
        new Date(2026, 11, 21, 19, 1, 0)
      )
    ).toBe(true);
  });

  it('StorageHealthBanner e BackupAndUpdatePanel renderizam corretamente os alertas, pasta e backup diário', async () => {
    resetStorageAlertsForTest();
    const emptyHtml = renderToStaticMarkup(
      React.createElement(StorageHealthBanner, { onOpenBackup: () => {} })
    );
    expect(emptyHtml).toBe('');

    reportStorageError('locadecora_clientes_v1', 'Falha de teste ao salvar');
    const warnHtml = renderToStaticMarkup(
      React.createElement(StorageHealthBanner, { onOpenBackup: () => {} })
    );
    expect(warnHtml).toContain('Atenção: falha ao salvar dados neste computador');
    expect(warnHtml).toContain('Abrir Backup');
    expect(warnHtml).toContain('Dispensar aviso de Clientes');

    markKeyCorrupted('locadecora_locacoes_v1');
    const errHtml = renderToStaticMarkup(
      React.createElement(StorageHealthBanner, { onOpenBackup: () => {} })
    );
    expect(errHtml).toContain('Dado salvo corrompido detectado');
    expect(errHtml).not.toContain('Dispensar aviso de Locações');

    globalThis.localStorage.setItem(
      'locadecora_backup_v1',
      JSON.stringify({
        settings: {
          ...useBackupStore.getState().settings,
          autoDailyBackup: true,
          autoBackupTime: '19:30',
          extraFolderPath: '',
        },
        backups: [
          {
            id: 'bkp-file-1',
            fileName: 'ZiNC_backup_teste.zip',
            createdAtIso: '2026-12-21T19:00:00.000Z',
            createdAtLabel: '21/12/2026 às 16:00',
            appVersion: PRODUCT_VERSION,
            schemaVersion: APP_SCHEMA_VERSION,
            sizeBytes: 2048,
            encrypted: false,
            integrityOk: true,
            sha256Prefix: 'abcdef',
            reason: 'automatico',
            extraFolderSynced: true,
            storageMode: 'file',
            filePath: '/tmp/ZiNC_backup_teste.zip',
          },
        ],
        skippedVersion: null,
        snoozedDateIso: null,
      })
    );

    vi.resetModules();
    const { BackupAndUpdatePanel: HydratedPanel } = await import(
      '../src/modules/backup/BackupAndUpdatePanel'
    );
    const panelHtml = renderToStaticMarkup(
      React.createElement(HydratedPanel, { mode: 'admin', onNotify: () => {} })
    );
    expect(panelHtml).toContain('Backup automático diário');
    expect(panelHtml).toContain('value="19:30"');
    expect(panelHtml).toContain('Escolher pasta');
    expect(panelHtml).toContain('Arquivo na pasta');
    expect(panelHtml).toContain('Sem pasta definida');
  });
});
