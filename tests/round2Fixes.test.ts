import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModuleSnapshotInput, ModuleSnapshotRecord, ZincRepository } from '../src/data/types';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { DEFAULT_RENTAL_RULES, DEFAULT_ROLES } from '../src/modules/acesso/defaults';
import {
  getActivePermissionContext,
  getMaxDiscountPercent,
  hasModuleAction,
  hasSensitivePermission,
  setHeadlessTestModeForTests,
} from '../src/modules/acesso/permissions';
import {
  enterTrainingMode,
  exitTrainingMode,
  inspectTrainingStateOnStartup,
  isTrainingModeActive,
  recoverTrainingModeOnStartup,
  TRAINING_MODE_ACTIVE_KEY,
  TRAINING_MODE_SNAPSHOT_KEY,
  TRAINING_PROTECT_ERROR_MESSAGE,
} from '../src/modules/ajuda/trainingMode';
import { useBackupStore } from '../src/modules/backup/backupStore';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { CustomerModal } from '../src/modules/clientes/CustomerModal';
import { CustomersView } from '../src/modules/clientes/CustomersView';
import { useCustomersStore } from '../src/modules/clientes/customersStore';
import { StockHeatmapTab, StockOverviewTab } from '../src/modules/estoque/StockTabsPrimary';
import { useStockStore } from '../src/modules/estoque/stockStore';
import {
  activateDatabaseRuntime,
  deactivateDatabaseRuntimeForTest,
  rehydrateAllRegisteredStores,
} from '../src/shared/storage/safeLocalStorage';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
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

function createFakeRepo(options?: {
  failKey?: string;
  corruptReadBackKey?: string;
}): {
  repo: Partial<ZincRepository>;
  backingMap: Map<string, ModuleSnapshotRecord>;
} {
  const backingMap = new Map<string, ModuleSnapshotRecord>();
  const repo: Partial<ZincRepository> = {
    mode: 'desktop',
    engineLabel: 'SQLite Teste',
    init: async () => {},
    saveModuleState: async (input: ModuleSnapshotInput) => {
      if (options?.failKey === input.storageKey) {
        throw new Error('QuotaExceededError: disco cheio');
      }
      const record: ModuleSnapshotRecord = {
        storageKey: input.storageKey,
        moduleLabel: input.moduleLabel,
        payloadJson: input.payloadJson,
        recordCount: input.recordCount,
        checksumSha256: input.checksumSha256,
        schemaVersion: input.schemaVersion,
        migratedFrom: input.migratedFrom,
        atualizado_em: new Date().toISOString(),
      };
      backingMap.set(input.storageKey, record);
      return record;
    },
    getModuleState: async (storageKey: string) => {
      const rec = backingMap.get(storageKey) ?? null;
      if (rec && options?.corruptReadBackKey === storageKey) {
        return { ...rec, payloadJson: rec.payloadJson.slice(0, 12) };
      }
      return rec;
    },
    listModuleStates: async () => Array.from(backingMap.values()),
    deleteModuleState: async (storageKey: string) => backingMap.delete(storageKey),
  };
  return { repo, backingMap };
}

async function createPreTrainingBackup() {
  const res = await useBackupStore.getState().createFullBackup({
    reason: 'pre_treinamento',
    actorName: 'Admin Teste',
  });
  expect(res.ok).toBe(true);
  expect(res.record).toBeTruthy();
  return {
    backupId: res.record!.id,
    fileName: res.record!.fileName,
  };
}

describe('Rodada 2 — Tarefas A, B e C', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    vi.useRealTimers();
    setHeadlessTestModeForTests(false);
    deactivateDatabaseRuntimeForTest();
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    useAccessStore.setState({
      roles: DEFAULT_ROLES.map((r) => ({
        ...r,
        modules: { ...r.modules },
        sensitive: { ...r.sensitive },
      })),
      users: [],
      currentUserId: undefined,
      isAuthenticated: false,
      rentalRules: { ...DEFAULT_RENTAL_RULES },
    });
    useBackupStore.setState({
      backups: [],
      settings: {
        ...useBackupStore.getState().settings,
        lastBackupAtIso: null,
        extraFolderPath: '',
      },
    });
    useCatalogStore.getState().resetDemoCatalog();
    useCustomersStore.getState().resetDemoCustomers();
    useStockStore.getState().resetDemoStock();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    setHeadlessTestModeForTests(false);
    deactivateDatabaseRuntimeForTest();
    if (originalLocalStorage === undefined) {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true,
        writable: true,
      });
    }
  });

  describe('Tarefa A — Blindagem do Modo Treinamento', () => {
    it('recusa iniciar treinamento sem backup em arquivo válido prévio', async () => {
      const realCustomer = useCustomersStore
        .getState()
        .quickCreateCustomer('Cliente Real Sem Backup', '(11) 98888-0001');

      const res = await enterTrainingMode();
      expect(res.ok).toBe(false);
      expect(res.requiresFileBackup).toBe(true);
      expect(isTrainingModeActive()).toBe(false);
      expect(
        useCustomersStore.getState().customers.some((c) => c.id === realCustomer.id)
      ).toBe(true);
    });

    it('não entra no treinamento se a gravação da cópia (localStorage cheio) falhar e preserva os dados reais', async () => {
      const realCustomer = useCustomersStore
        .getState()
        .quickCreateCustomer('Cliente Real VIP Disco Cheio', '(11) 98888-0002');
      const fileBackupVerified = await createPreTrainingBackup();

      const originalSetItem = globalThis.localStorage.setItem.bind(globalThis.localStorage);
      vi.spyOn(globalThis.localStorage, 'setItem').mockImplementation((key: string, val: string) => {
        if (key === TRAINING_MODE_SNAPSHOT_KEY) {
          const err = new Error('QuotaExceededError');
          err.name = 'QuotaExceededError';
          throw err;
        }
        originalSetItem(key, val);
      });

      const res = await enterTrainingMode({ fileBackupVerified });
      expect(res.ok).toBe(false);
      expect(res.error).toBe(TRAINING_PROTECT_ERROR_MESSAGE);
      expect(isTrainingModeActive()).toBe(false);
      expect(globalThis.localStorage.getItem(TRAINING_MODE_ACTIVE_KEY)).toBeNull();
      expect(globalThis.localStorage.getItem(TRAINING_MODE_SNAPSHOT_KEY)).toBeNull();

      // Dados reais permanecem intactos na store e no armazenamento
      expect(
        useCustomersStore.getState().customers.some((c) => c.id === realCustomer.id)
      ).toBe(true);
      expect(globalThis.localStorage.getItem('locadecora_clientes_v1')).toContain(
        'Cliente Real VIP Disco Cheio'
      );
    });

    it('detecta leitura de volta divergente no banco de dados e aborta sem perder dados reais', async () => {
      const { repo } = createFakeRepo({ corruptReadBackKey: TRAINING_MODE_SNAPSHOT_KEY });
      const repoModule = await import('../src/data/repository');
      vi.spyOn(repoModule, 'getRepository').mockReturnValue(repo as ZincRepository);

      activateDatabaseRuntime(async (key, serializedJson) => {
        await repo.saveModuleState!({
          storageKey: key,
          moduleLabel: key,
          payloadJson: serializedJson,
          recordCount: 1,
          checksumSha256: 'chk',
          schemaVersion: 3,
          migratedFrom: 'sqlite',
        });
      });

      const realCustomer = useCustomersStore
        .getState()
        .quickCreateCustomer('Cliente Real DB ReadBack', '(11) 97777-0003');
      const fileBackupVerified = await createPreTrainingBackup();

      const res = await enterTrainingMode({ fileBackupVerified });
      expect(res.ok).toBe(false);
      expect(res.error).toBe(TRAINING_PROTECT_ERROR_MESSAGE);
      expect(isTrainingModeActive()).toBe(false);
      expect(
        useCustomersStore.getState().customers.some((c) => c.id === realCustomer.id)
      ).toBe(true);
    });

    it('detecta fechamento durante o treinamento e restaura 100% dos dados reais ao reabrir (armazenados no banco)', async () => {
      const { repo, backingMap } = createFakeRepo();
      const repoModule = await import('../src/data/repository');
      vi.spyOn(repoModule, 'getRepository').mockReturnValue(repo as ZincRepository);

      activateDatabaseRuntime(async (key, serializedJson) => {
        await repo.saveModuleState!({
          storageKey: key,
          moduleLabel: key,
          payloadJson: serializedJson,
          recordCount: 1,
          checksumSha256: 'chk',
          schemaVersion: 3,
          migratedFrom: 'sqlite',
        });
      });

      const realCustomer = useCustomersStore
        .getState()
        .quickCreateCustomer('Cliente Real Oficial Reabertura', '(11) 96666-0004');
      const fileBackupVerified = await createPreTrainingBackup();

      const entered = await enterTrainingMode({ fileBackupVerified });
      expect(entered.ok).toBe(true);
      expect(backingMap.has(TRAINING_MODE_SNAPSHOT_KEY)).toBe(true);
      expect(backingMap.has(TRAINING_MODE_ACTIVE_KEY)).toBe(true);

      // Altera dados dentro do treinamento
      useCustomersStore
        .getState()
        .quickCreateCustomer('Cliente Temporário de Treino', '(11) 91111-9999');

      // Simula fechamento e reabertura do programa: limpa cache em memória e recarrega do banco
      const reopenedCache = new Map<string, string>();
      for (const [k, rec] of backingMap.entries()) {
        reopenedCache.set(k, rec.payloadJson);
      }
      activateDatabaseRuntime(async (key, serializedJson) => {
        await repo.saveModuleState!({
          storageKey: key,
          moduleLabel: key,
          payloadJson: serializedJson,
          recordCount: 1,
          checksumSha256: 'chk',
          schemaVersion: 3,
          migratedFrom: 'sqlite',
        });
      }, reopenedCache);
      rehydrateAllRegisteredStores();

      const startup = await inspectTrainingStateOnStartup();
      expect(startup.active).toBe(true);
      expect(startup.hasValidSnapshot).toBe(true);
      expect(startup.startedAtIso).toBeTruthy();

      const recovered = await recoverTrainingModeOnStartup();
      expect(recovered.wasActive).toBe(true);
      expect(recovered.restored).toBe(true);
      expect(isTrainingModeActive()).toBe(false);

      const finalCustomers = useCustomersStore.getState().customers;
      expect(finalCustomers.some((c) => c.id === realCustomer.id)).toBe(true);
      expect(finalCustomers.some((c) => c.nome === 'Cliente Temporário de Treino')).toBe(false);
    });

    it('bloqueia backup automático/manual e restauração durante o treinamento, e identifica backup explícito como treinamento', async () => {
      const fileBackupVerified = await createPreTrainingBackup();
      const realLastBackupIso = useBackupStore.getState().settings.lastBackupAtIso;
      expect(realLastBackupIso).toBeTruthy();

      const entered = await enterTrainingMode({ fileBackupVerified });
      expect(entered.ok).toBe(true);

      const autoRes = await useBackupStore.getState().createFullBackup({
        reason: 'automatico',
        actorName: 'Agendador',
      });
      expect(autoRes.ok).toBe(false);
      expect(autoRes.error).toContain('Treinamento');

      const manualRes = await useBackupStore.getState().createFullBackup({
        reason: 'manual',
        actorName: 'Operador',
      });
      expect(manualRes.ok).toBe(false);
      expect(manualRes.error).toContain('Treinamento');

      const restoreRes = await useBackupStore.getState().restoreBackup({
        backupId: fileBackupVerified.backupId,
      });
      expect(restoreRes.ok).toBe(false);

      const taggedRes = await useBackupStore.getState().createFullBackup({
        reason: 'manual',
        allowTrainingBackup: true,
        actorName: 'Instrutor',
      });
      expect(taggedRes.ok).toBe(true);
      expect(taggedRes.record?.reason).toBe('treinamento');
      expect(taggedRes.record?.isTrainingBackup).toBe(true);
      expect(taggedRes.record?.fileName).toContain('LocaDecora_TREINAMENTO_');
      // Não deve atualizar o horário do último backup real
      expect(useBackupStore.getState().settings.lastBackupAtIso).toBe(realLastBackupIso);

      await exitTrainingMode();
    });
  });

  describe('Tarefa B — Datas dinâmicas (sem 2026-12-19 fixo)', () => {
    it('usa a data atual simulada (2028-03-14) no CustomerModal, CustomersView e StockTabsPrimary', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2028-03-14T15:00:00'));

      // 1. CustomerModal — consentimento LGPD usa 2028-03-14, não 2026-12-19
      const modalHtml = renderToStaticMarkup(
        React.createElement(CustomerModal, {
          open: true,
          editingCustomer: null,
          onClose: () => {},
          onNotify: () => {},
        })
      );
      expect(modalHtml).not.toContain('2026-12-19');
      expect(modalHtml).not.toContain('19/12/2026');

      // 2. CustomersView — calcula inatividade contra 2028-03-14 (cliente de 2027-01-01 vira inativo)
      useCustomersStore.setState({
        customers: [
          {
            ...useCustomersStore.getState().customers[0],
            id: 'cli-date-test',
            nome: 'Cliente Simulação Data',
            ultimaLocacaoData: '2026-11-10',
            anonimizado: false,
          },
        ],
      });
      const customersHtml = renderToStaticMarkup(
        React.createElement(CustomersView, { onNotify: () => {} })
      );
      expect(customersHtml).not.toContain('2026-12-19');
      expect(customersHtml).not.toContain('19/12/2026');

      // 3. StockOverviewTab & StockHeatmapTab — período inicial usa 2028-03-14 e 2028-03-17
      const overviewHtml = renderToStaticMarkup(React.createElement(StockOverviewTab));
      expect(overviewHtml).not.toContain('2026-12-19');

      const heatmapHtml = renderToStaticMarkup(React.createElement(StockHeatmapTab));
      expect(heatmapHtml).toContain('2028-03-14');
      expect(heatmapHtml).toContain('2028-03-17');
      expect(heatmapHtml).not.toContain('2026-12-19');
      expect(heatmapHtml).not.toContain('2026-12-22');
    });
  });

  describe('Tarefa C — Permissões fail-closed quando não há usuários', () => {
    it('nega todas as permissões quando a lista de usuários está vazia e o modo de teste não foi ativado', () => {
      const ctx = getActivePermissionContext();
      expect(ctx.isAuthenticated).toBe(false);
      expect(ctx.isHeadlessTest).toBe(false);
      expect(hasSensitivePermission('verFinanceiro')).toBe(false);
      expect(hasSensitivePermission('ajustarEstoque')).toBe(false);
      expect(hasSensitivePermission('cancelarContratoAssinado')).toBe(false);
      expect(hasModuleAction('clientes', 'editar')).toBe(false);
      expect(getMaxDiscountPercent()).toBe(0);
    });

    it('libera modo headless apenas quando explicitamente ativado em ambiente de teste', () => {
      setHeadlessTestModeForTests(true);
      expect(getActivePermissionContext().isHeadlessTest).toBe(true);
      expect(hasSensitivePermission('verFinanceiro')).toBe(true);
      expect(getMaxDiscountPercent()).toBe(100);

      setHeadlessTestModeForTests(false);
      expect(getActivePermissionContext().isHeadlessTest).toBe(false);
      expect(hasSensitivePermission('verFinanceiro')).toBe(false);
      expect(getMaxDiscountPercent()).toBe(0);
    });

    it('bloqueia setRentalRules e updateRoleSensitive sem usuário autenticado e só libera no modo de teste explícito', () => {
      const store = useAccessStore.getState();
      expect(store.users).toHaveLength(0);
      expect(store.isAuthenticated).toBe(false);

      const prevRules = { ...store.rentalRules };
      const prevAtendimento = {
        ...store.roles.find((r) => r.id === 'atendimento')!.sensitive,
      };

      // Sem usuário e sem setHeadlessTestModeForTests(true): nada pode ser alterado
      store.setRentalRules({ devolucaoDiasPadrao: 99, validadeOrcamentoDias: 45 });
      store.updateRoleSensitive('atendimento', {
        verFinanceiro: true,
        alterarRegrasLocacao: true,
      });

      expect(useAccessStore.getState().rentalRules).toEqual(prevRules);
      expect(
        useAccessStore.getState().roles.find((r) => r.id === 'atendimento')!.sensitive
      ).toEqual(prevAtendimento);

      // Com modo headless explícito para testes automatizados: libera
      setHeadlessTestModeForTests(true);
      useAccessStore.getState().setRentalRules({ devolucaoDiasPadrao: 5 });
      useAccessStore
        .getState()
        .updateRoleSensitive('atendimento', { alterarRegrasLocacao: true });

      expect(useAccessStore.getState().rentalRules.devolucaoDiasPadrao).toBe(5);
      expect(
        useAccessStore.getState().roles.find((r) => r.id === 'atendimento')!.sensitive
          .alterarRegrasLocacao
      ).toBe(true);
    });
  });
});
