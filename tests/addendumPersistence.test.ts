import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_INFO, DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { useBackupStore } from '../src/modules/backup/backupStore';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useContractsStore } from '../src/modules/contratos/contractsStore';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';

function createMemoryStorage() {
  const map = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
  return { map, storage };
}

describe('Tarefa 2 — Persistência, assinatura e disponibilidade de aditivos', () => {
  const prevStorage = globalThis.localStorage;
  let memory: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    memory = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: memory.storage,
    });
    useRentalsStore.getState().resetDemoRentals();
    useContractsStore.getState().resetDemoContracts();
    useAdvancedRentalsStore.getState().resetDemoAdvanced();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: prevStorage,
    });
  });

  it('grava alterações do aditivo em locadecora_locacoes_v1 e locadecora_contratos_v1 e nasce pendente de assinatura', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const beforeTotal = rental.totalCents;
    const doc = useContractsStore
      .getState()
      .generateFromRental(
        rental,
        'entrega_montagem',
        DEFAULT_COMPANY_INFO,
        undefined,
        DEFAULT_RENTAL_RULES,
        'Erasmo'
      );
    useContractsStore.getState().signOnScreen(
      doc.id,
      {
        clienteNome: rental.clienteNome,
        clienteDataUrl: 'data:image/png;base64,C',
        empresaNome: 'ZiNC',
        empresaDataUrl: 'data:image/png;base64,Z',
      },
      'Erasmo'
    );

    const adt = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'prorrogar_devolucao',
        descricao: 'Prorrogação por 2 dias',
        novaDataDevolucao: '2026-12-25',
      },
      { ...DEFAULT_RENTAL_RULES, prorrogacaoTaxaDiaPercent: 10 },
      'Erasmo'
    );

    expect(adt).not.toBeNull();
    // Deve nascer pendente até haver assinatura real
    expect(adt!.assinado).toBe(false);

    // Confere diretamente o que foi GRAVADO no localStorage
    const savedRentals = JSON.parse(memory.map.get('locadecora_locacoes_v1') || '[]');
    const persistedRental = savedRentals.find((r: { id: string }) => r.id === rental.id);
    expect(persistedRental.dataDevolucaoPrevista).toBe('2026-12-25');
    expect(persistedRental.totalCents).toBeGreaterThan(beforeTotal);

    const savedContractsRoot = JSON.parse(memory.map.get('locadecora_contratos_v1') || '{}');
    const persistedContract = savedContractsRoot.contracts.find(
      (c: { id: string }) => c.id === doc.id
    );
    expect(persistedContract.status).toBe('aditado');
    expect(persistedContract.versao).toBe(2);
    expect(persistedContract.dataDevolucaoPrevista).toBe('2026-12-25');

    const savedAdv = JSON.parse(memory.map.get('locadecora_locacao_avancada_v1') || '{}');
    const persistedAdt = savedAdv.addendums.find((a: { id: string }) => a.id === adt!.id);
    expect(persistedAdt.assinado).toBe(false);
  });

  it('permite assinar um aditivo pendente e persiste no localStorage', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const adt = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'ajustar_valor',
        descricao: 'Ajuste de frete extra',
        manualDiffCents: 15000,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    )!;
    expect(adt.assinado).toBe(false);

    const store = useAdvancedRentalsStore.getState() as unknown as {
      signAddendum: (id: string, actorName: string) => boolean;
    };
    expect(store.signAddendum(adt.id, 'Erasmo')).toBe(true);

    const savedAdv = JSON.parse(memory.map.get('locadecora_locacao_avancada_v1') || '{}');
    const persistedAdt = savedAdv.addendums.find((a: { id: string }) => a.id === adt.id);
    expect(persistedAdt.assinado).toBe(true);
    expect(persistedAdt.assinadoPor).toBe('Erasmo');
    expect(persistedAdt.assinadoEm).toBeTruthy();
  });

  it('bloqueia prorrogação quando falta estoque no período estendido', () => {
    const prod = useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!;
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const originalDate = rental.dataDevolucaoPrevista;

    // Cria outra locação confirmada que ocupa todo o estoque remanescente entre 24/12 e 26/12
    const blocker = {
      ...rental,
      id: 'loc-blocker-test',
      numero: 'LOC-2026-9999',
      status: 'confirmada' as const,
      dataRetirada: '2026-12-24',
      dataEvento: '2026-12-25',
      dataDevolucaoPrevista: '2026-12-26',
      itens: [
        {
          ...rental.itens[0],
          productId: prod.id,
          quantidade: prod.estoqueTotal,
        },
      ],
    };
    useRentalsStore.setState((s) => ({ rentals: [...s.rentals, blocker] }));

    const result = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'prorrogar_devolucao',
        descricao: 'Tentativa sem estoque',
        novaDataDevolucao: '2026-12-25',
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );

    expect(result).toBeNull();
    const afterRental = useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!;
    expect(afterRental.dataDevolucaoPrevista).toBe(originalDate);
  });

  it('lista aditivos antigos inconsistentes sem recalcular nem alterar contratos salvos', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const originalTotal = rental.totalCents;
    const originalDate = rental.dataDevolucaoPrevista;

    // Simula um aditivo antigo que ficou salvo só em advancedStore (não gravado na locação)
    const prev = useAdvancedRentalsStore.getState();
    useAdvancedRentalsStore.setState({
      addendums: [
        {
          id: 'adt-legacy-lost',
          numero: 'ADT-2026-0099',
          rentalId: rental.id,
          rentalNumero: rental.numero,
          clienteNome: rental.clienteNome,
          versaoContrato: 2,
          tipo: 'prorrogar_devolucao',
          descricao: 'Aditivo perdido antes da correção',
          diferencaCents: 20000,
          novaDataDevolucao: '2026-12-28',
          assinado: true,
          criadoEm: '2026-12-19 10:00',
          criadoPor: 'Admin',
        },
        ...prev.addendums,
      ],
    });

    const store = useAdvancedRentalsStore.getState() as unknown as {
      findInconsistentAddendums: () => Array<{ addendumId: string; motivo: string }>;
    };
    const issues = store.findInconsistentAddendums();
    expect(issues.some((i) => i.addendumId === 'adt-legacy-lost')).toBe(true);

    // Garante que NÃO recalculou nem alterou a locação antiga automaticamente
    const unchanged = useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!;
    expect(unchanged.totalCents).toBe(originalTotal);
    expect(unchanged.dataDevolucaoPrevista).toBe(originalDate);
  });

  it('bloqueia prorrogação para data anterior ou igual à devolução atual', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const originalDate = rental.dataDevolucaoPrevista;

    const sameDay = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'prorrogar_devolucao',
        descricao: 'Mesma data',
        novaDataDevolucao: originalDate,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );
    expect(sameDay).toBeNull();
    expect(useAdvancedRentalsStore.getState().lastAddendumError).toMatch(/posterior/i);

    const earlier = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'prorrogar_devolucao',
        descricao: 'Data anterior',
        novaDataDevolucao: '2026-12-21',
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );
    expect(earlier).toBeNull();
  });

  it('valida estoque e grava o item adicionado em rental.itens no localStorage ao acrescentar_item', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const prod = useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!;
    const beforeQty = rental.itens
      .filter((i) => i.productId === prod.id)
      .reduce((s, i) => s + i.quantidade, 0);

    // Tenta adicionar mais do que existe em estoque
    const blocked = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'acrescentar_item',
        descricao: 'Acima do estoque',
        itemProductId: prod.id,
        itemNome: prod.nome,
        itemQtd: prod.estoqueTotal + 50,
        itemUnitCents: prod.valorLocacaoCents,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );
    expect(blocked).toBeNull();

    // Adiciona quantidade disponível e confere gravação em locadecora_locacoes_v1
    const ok = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'acrescentar_item',
        descricao: '+5 cadeiras',
        itemProductId: prod.id,
        itemNome: prod.nome,
        itemQtd: 5,
        itemUnitCents: prod.valorLocacaoCents,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );
    expect(ok).not.toBeNull();

    const savedRentals = JSON.parse(memory.map.get('locadecora_locacoes_v1') || '[]');
    const persisted = savedRentals.find((r: { id: string }) => r.id === rental.id);
    const afterQty = persisted.itens
      .filter((i: { productId: string }) => i.productId === prod.id)
      .reduce((s: number, i: { quantidade: number }) => s + i.quantidade, 0);
    expect(afterQty).toBe(beforeQty + 5);
  });

  it('recalcula lastBackupAtIso ao excluir o último backup', async () => {
    const res = await useBackupStore.getState().createFullBackup({
      reason: 'manual',
      actorName: 'Erasmo',
    });
    expect(res.ok).toBe(true);
    expect(useBackupStore.getState().settings.lastBackupAtIso).toBeTruthy();

    for (const b of useBackupStore.getState().backups) {
      useBackupStore.getState().deleteBackup(b.id);
    }

    const saved = JSON.parse(memory.map.get('locadecora_backup_v1') || '{}');
    expect(saved.backups).toHaveLength(0);
    expect(saved.settings.lastBackupAtIso).toBeNull();
  });
});
