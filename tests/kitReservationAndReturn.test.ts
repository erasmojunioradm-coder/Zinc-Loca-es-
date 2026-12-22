import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useStockStore } from '../src/modules/estoque/stockStore';
import { useKitsGalleryStore } from '../src/modules/kits_galeria/kitsGalleryStore';
import type { ThemeKit } from '../src/modules/kits_galeria/types';
import {
  checkItemAvailabilityForRental,
  expandRentalDemandByProduct,
} from '../src/modules/locacao/rentalAvailabilityEngine';
import { RentalOperationsModal } from '../src/modules/locacao/RentalOperationsModal';
import {
  getReturnConferenceLines,
  useRentalsStore,
  validateReturnConference,
} from '../src/modules/locacao/rentalsStore';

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

describe('Tarefa 16 — Kits reservam peças e somam linhas repetidas', () => {
  const prevStorage = globalThis.localStorage;
  let memory: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    memory = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: memory.storage,
    });
    useCatalogStore.getState().resetDemoCatalog();
    useStockStore.getState().resetDemoStock();
    useKitsGalleryStore.getState().resetDemoKitsGallery();
    useRentalsStore.getState().resetDemoRentals();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: prevStorage,
    });
  });

  function makeTestKit(productAId: string, productBId: string): ThemeKit {
    return {
      id: 'kit-test-1',
      codigo: 'KIT-T1',
      nome: 'Kit Teste Jantar',
      tema: 'Clássico',
      descricao: 'Kit de teste',
      precoKitCents: 100000,
      capacidadePessoas: 10,
      capacidadeMesas: 1,
      itens: [
        { productId: productAId, quantidade: 6, obrigatorio: true },
        { productId: productBId, quantidade: 2, obrigatorio: true },
      ],
      servicosIds: [],
      fotos: [],
      ativo: true,
      mostrarNaVitrine: false,
      criadoEm: '2026-12-01T00:00:00.000Z',
      atualizadoEm: '2026-12-01T00:00:00.000Z',
      demonstracao: false,
    };
  }

  it('expande kits, soma linhas repetidas do mesmo produto e ignora serviços/kits ausentes', () => {
    const [prodA, prodB] = useCatalogStore.getState().items.filter((i) => i.tipo !== 'servico' && !i.excluidoEm && i.estoqueTotal >= 20);
    const kit = makeTestKit(prodA.id, prodB.id);

    const demand = expandRentalDemandByProduct(
      [
        { productId: prodA.id, tipo: 'produto', quantidade: 4 },
        { productId: prodA.id, tipo: 'produto', quantidade: 3 },
        { productId: kit.id, tipo: 'kit', quantidade: 2 },
        { productId: 'srv-1', tipo: 'servico', quantidade: 1 },
        { productId: 'kit-inexistente', tipo: 'kit', quantidade: 5 },
      ],
      [kit]
    );

    expect(demand.get(prodA.id)).toBe(4 + 3 + 2 * 6);
    expect(demand.get(prodB.id)).toBe(2 * 2);
    expect(demand.has('srv-1')).toBe(false);
    expect(demand.has('kit-inexistente')).toBe(false);
  });

  it('checkItemAvailabilityForRental desconta peças de kits alugados e linhas repetidas no mesmo contrato', () => {
    const catalog = useCatalogStore.getState().items;
    const [prodA, prodB] = catalog.filter((i) => i.tipo !== 'servico' && !i.excluidoEm && i.estoqueTotal >= 20);
    const kit = makeTestKit(prodA.id, prodB.id);
    const base = useRentalsStore.getState().rentals[0];

    const rentalWithKitAndDuplicates = {
      ...base,
      id: 'loc-kit-reserve',
      numero: 'LOC-2026-9001',
      status: 'confirmada' as const,
      dataRetirada: '2027-03-10',
      dataEvento: '2027-03-11',
      dataDevolucaoPrevista: '2027-03-12',
      itens: [
        {
          id: 'li-1',
          productId: kit.id,
          codigo: kit.codigo,
          nome: kit.nome,
          tipo: 'kit' as const,
          quantidade: 2, // 12 un de prodA
          valorUnitarioCents: kit.precoKitCents,
          valorReposicaoCents: 0,
          checkedOutQty: 0,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
        {
          id: 'li-2',
          productId: prodA.id,
          codigo: prodA.codigo,
          nome: prodA.nome,
          tipo: 'produto' as const,
          quantidade: 3,
          valorUnitarioCents: prodA.valorLocacaoCents,
          valorReposicaoCents: prodA.valorReposicaoCents,
          checkedOutQty: 0,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
        {
          id: 'li-3',
          productId: prodA.id,
          codigo: prodA.codigo,
          nome: prodA.nome,
          tipo: 'produto' as const,
          quantidade: 5,
          valorUnitarioCents: prodA.valorLocacaoCents,
          valorReposicaoCents: prodA.valorReposicaoCents,
          checkedOutQty: 0,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
    };

    const report = checkItemAvailabilityForRental(
      prodA,
      5,
      '2027-03-10',
      '2027-03-12',
      catalog,
      [rentalWithKitAndDuplicates],
      [],
      [],
      { kits: [kit], todayIso: '2027-03-01' }
    );

    // 12 (kit) + 3 + 5 = 20 bloqueadas
    expect(report.availableQty).toBe(Math.max(0, prodA.estoqueTotal - 20));
    expect(report.conflicts).toHaveLength(1);
    expect(report.conflicts[0].contratoNumero).toBe('LOC-2026-9001');
    expect(report.conflicts[0].quantidade).toBe(20);
  });

  it('expande kits na conferência de devolução e aplica cobrança, manutenção e perda por peça', () => {
    const catalog = useCatalogStore.getState().items;
    const [prodA, prodB] = catalog.filter((i) => i.tipo !== 'servico' && !i.excluidoEm && i.estoqueTotal >= 20);
    const kit = makeTestKit(prodA.id, prodB.id);
    useKitsGalleryStore.setState((s) => ({ kits: [kit, ...s.kits] }));

    const base = useRentalsStore.getState().rentals[0];
    const kitRental = {
      ...base,
      id: 'loc-kit-return',
      numero: 'LOC-2026-9002',
      status: 'na_rua' as const,
      cobrancaDanosCents: 0,
      totalCents: 200000,
      valorPagoCents: 100000,
      saldoCents: 100000,
      itens: [
        {
          id: 'li-kit-1',
          productId: kit.id,
          codigo: kit.codigo,
          nome: kit.nome,
          tipo: 'kit' as const,
          quantidade: 2, // 12 de prodA e 4 de prodB
          valorUnitarioCents: kit.precoKitCents,
          valorReposicaoCents: 0,
          checkedOutQty: 2,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
    };
    useRentalsStore.setState((s) => ({ rentals: [kitRental, ...s.rentals] }));

    const expanded = getReturnConferenceLines(kitRental, [kit], catalog);
    expect(expanded).toHaveLength(2);
    expect(expanded[0].checkedOutQty).toBe(12);
    expect(expanded[0].valorReposicaoCents).toBe(prodA.valorReposicaoCents);
    expect(expanded[1].checkedOutQty).toBe(4);
    expect(expanded[1].valorReposicaoCents).toBe(prodB.valorReposicaoCents);

    // Render do modal via SSR (usa um kit presente no estado inicial da store, pois renderToStaticMarkup lê getInitialState)
    const defaultKit = useKitsGalleryStore
      .getState()
      .kits.find((k) => k.id !== kit.id && k.itens.length > 0)!;
    const defaultKitRental = {
      ...kitRental,
      itens: [
        {
          id: 'li-default-kit',
          productId: defaultKit.id,
          codigo: defaultKit.codigo,
          nome: defaultKit.nome,
          tipo: 'kit' as const,
          quantidade: 2,
          valorUnitarioCents: defaultKit.precoKitCents,
          valorReposicaoCents: 0,
          checkedOutQty: 2,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
    };
    const html = renderToStaticMarkup(
      React.createElement(RentalOperationsModal, {
        mode: 'devolucao',
        rental: defaultKitRental,
        onClose: () => {},
        onCheckout: () => {},
        onReturn: () => {},
      })
    );
    expect(html).toContain(`(do kit ${defaultKit.nome})`);
    expect(html).toContain(`max="${defaultKit.itens[0].quantidade * 2}"`);

    // Rejeita misturar conferência do kit inteiro com peças do mesmo kit
    const mixed = validateReturnConference(
      kitRental,
      [
        { lineId: 'li-kit-1', okQty: 2, brokenQty: 0, lostQty: 0 },
        { lineId: expanded[0].id, okQty: 12, brokenQty: 0, lostQty: 0 },
      ],
      { kits: [kit], catalog }
    );
    expect(mixed.ok).toBe(false);

    const maintBefore = useStockStore.getState().maintenanceOrders.length;
    const stockABefore = useCatalogStore.getState().items.find((p) => p.id === prodA.id)!.estoqueTotal;

    // 2 quebradas + 1 perdida de prodA; prodB tudo OK
    const res = useRentalsStore.getState().performReturn(
      kitRental.id,
      [
        { lineId: expanded[0].id, okQty: 9, brokenQty: 2, lostQty: 1 },
        { lineId: expanded[1].id, okQty: 4, brokenQty: 0, lostQty: 0 },
      ],
      'Avaria em peças do kit',
      'Marcos'
    );

    const expectedDamages = 3 * prodA.valorReposicaoCents;
    expect(res.ok).toBe(true);
    expect(res.totalDamagesCents).toBe(expectedDamages);

    const afterRental = useRentalsStore.getState().rentals.find((r) => r.id === kitRental.id)!;
    expect(afterRental.cobrancaDanosCents).toBe(expectedDamages);
    expect(afterRental.totalCents).toBe(200000 + expectedDamages);
    expect(afterRental.status).toBe('devolvida');
    expect(afterRental.historico[0].detalhe).toContain(prodA.nome);

    expect(useStockStore.getState().maintenanceOrders.length).toBe(maintBefore + 1);
    const createdOrder = useStockStore.getState().maintenanceOrders[0];
    expect(createdOrder.productId).toBe(prodA.id);
    expect(createdOrder.quantidade).toBe(2);

    const stockAAfter = useCatalogStore.getState().items.find((p) => p.id === prodA.id)!.estoqueTotal;
    expect(stockAAfter).toBe(stockABefore - 1);
  });

  it('fallback: devolução informada na linha do kit inteiro também propaga danos, manutenção e perda', () => {
    const catalog = useCatalogStore.getState().items;
    const [prodA, prodB] = catalog.filter((i) => i.tipo !== 'servico' && !i.excluidoEm && i.estoqueTotal >= 20);
    const kit = makeTestKit(prodA.id, prodB.id);
    useKitsGalleryStore.setState((s) => ({ kits: [kit, ...s.kits] }));

    const base = useRentalsStore.getState().rentals[0];
    const kitRental = {
      ...base,
      id: 'loc-kit-whole',
      numero: 'LOC-2026-9003',
      status: 'na_rua' as const,
      cobrancaDanosCents: 0,
      totalCents: 100000,
      valorPagoCents: 0,
      saldoCents: 100000,
      itens: [
        {
          id: 'li-kit-w',
          productId: kit.id,
          codigo: kit.codigo,
          nome: kit.nome,
          tipo: 'kit' as const,
          quantidade: 1,
          valorUnitarioCents: kit.precoKitCents,
          valorReposicaoCents: 0,
          checkedOutQty: 1,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
    };
    useRentalsStore.setState((s) => ({ rentals: [kitRental, ...s.rentals] }));

    const maintBefore = useStockStore.getState().maintenanceOrders.length;
    const res = useRentalsStore.getState().performReturn(
      kitRental.id,
      [{ lineId: 'li-kit-w', okQty: 0, brokenQty: 1, lostQty: 0 }],
      'Kit inteiro danificado',
      'Marcos'
    );

    expect(res.ok).toBe(true);
    expect(res.totalDamagesCents).toBe(
      6 * prodA.valorReposicaoCents + 2 * prodB.valorReposicaoCents
    );
    expect(useStockStore.getState().maintenanceOrders.length).toBe(maintBefore + 2);
  });

  it('agrega componente repetido dentro do mesmo kit e rejeita devolução acima do retirado sem efeitos colaterais', () => {
    const catalog = useCatalogStore.getState().items;
    const [prodA] = catalog.filter((i) => i.tipo !== 'servico' && !i.excluidoEm && i.estoqueTotal >= 20);
    const dupKit: ThemeKit = {
      ...makeTestKit(prodA.id, prodA.id),
      id: 'kit-dup-comp',
      itens: [
        { productId: prodA.id, quantidade: 3, obrigatorio: true },
        { productId: prodA.id, quantidade: 4, obrigatorio: true },
      ],
    };
    useKitsGalleryStore.setState((s) => ({ kits: [dupKit, ...s.kits] }));

    const base = useRentalsStore.getState().rentals[0];
    const rental = {
      ...base,
      id: 'loc-kit-dup-ret',
      numero: 'LOC-2026-9004',
      status: 'na_rua' as const,
      cobrancaDanosCents: 0,
      totalCents: 100000,
      valorPagoCents: 0,
      saldoCents: 100000,
      itens: [
        {
          id: 'li-dup-k',
          productId: dupKit.id,
          codigo: dupKit.codigo,
          nome: dupKit.nome,
          tipo: 'kit' as const,
          quantidade: 2, // (3 + 4) * 2 = 14 un
          valorUnitarioCents: dupKit.precoKitCents,
          valorReposicaoCents: 0,
          checkedOutQty: 2,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
    };
    useRentalsStore.setState((s) => ({ rentals: [rental, ...s.rentals] }));

    const demand = expandRentalDemandByProduct(rental.itens, [dupKit]);
    expect(demand.get(prodA.id)).toBe(14);

    const expanded = getReturnConferenceLines(rental, [dupKit], catalog);
    expect(expanded).toHaveLength(1);
    expect(expanded[0].checkedOutQty).toBe(14);

    const maintBefore = useStockStore.getState().maintenanceOrders.length;
    const stockBefore = useCatalogStore.getState().items.find((p) => p.id === prodA.id)!.estoqueTotal;

    const badRes = useRentalsStore.getState().performReturn(
      rental.id,
      [{ lineId: expanded[0].id, okQty: 10, brokenQty: 5, lostQty: 0 }],
      'Excedeu limite',
      'Marcos'
    );
    expect(badRes.ok).toBe(false);
    expect(badRes.error).toMatch(/ultrapassa/i);
    expect(useStockStore.getState().maintenanceOrders.length).toBe(maintBefore);
    expect(useCatalogStore.getState().items.find((p) => p.id === prodA.id)!.estoqueTotal).toBe(stockBefore);
  });

  it('checkExtensionAvailability detecta conflito de peça pertencente a kit', async () => {
    const { useAdvancedRentalsStore } = await import('../src/modules/locacao/advanced/advancedStore');
    const { DEFAULT_RENTAL_RULES } = await import('../src/modules/acesso/defaults');
    const catalog = useCatalogStore.getState().items;
    const [prodA, prodB] = catalog.filter((i) => i.tipo !== 'servico' && !i.excluidoEm && i.estoqueTotal >= 20);
    const qtyPerKit = Math.ceil(prodA.estoqueTotal * 0.7);
    const kit: ThemeKit = {
      ...makeTestKit(prodA.id, prodB.id),
      id: 'kit-ext-conflict',
      itens: [{ productId: prodA.id, quantidade: qtyPerKit, obrigatorio: true }],
    };
    useKitsGalleryStore.setState((s) => ({ kits: [kit, ...s.kits] }));

    const base = useRentalsStore.getState().rentals[0];
    const r1 = {
      ...base,
      id: 'loc-ext-1',
      numero: 'LOC-2027-0101',
      status: 'confirmada' as const,
      dataRetirada: '2027-05-01',
      dataEvento: '2027-05-02',
      dataDevolucaoPrevista: '2027-05-03',
      itens: [
        {
          id: 'li-ext-1',
          productId: kit.id,
          codigo: kit.codigo,
          nome: kit.nome,
          tipo: 'kit' as const,
          quantidade: 1,
          valorUnitarioCents: kit.precoKitCents,
          valorReposicaoCents: 0,
          checkedOutQty: 0,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
    };
    const r2 = {
      ...base,
      id: 'loc-ext-2',
      numero: 'LOC-2027-0102',
      status: 'confirmada' as const,
      dataRetirada: '2027-05-06',
      dataEvento: '2027-05-07',
      dataDevolucaoPrevista: '2027-05-08',
      itens: [
        {
          id: 'li-ext-2',
          productId: kit.id,
          codigo: kit.codigo,
          nome: kit.nome,
          tipo: 'kit' as const,
          quantidade: 1,
          valorUnitarioCents: kit.precoKitCents,
          valorReposicaoCents: 0,
          checkedOutQty: 0,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
    };
    useRentalsStore.setState({ rentals: [r1, r2] });

    const okCheck = useAdvancedRentalsStore
      .getState()
      .checkExtensionAvailability(r1.id, '2027-05-04', DEFAULT_RENTAL_RULES);
    expect(okCheck.ok).toBe(true);

    const conflictCheck = useAdvancedRentalsStore
      .getState()
      .checkExtensionAvailability(r1.id, '2027-05-07', DEFAULT_RENTAL_RULES);
    expect(conflictCheck.ok).toBe(false);
    expect(conflictCheck.conflicts[0].productId).toBe(prodA.id);
    expect(conflictCheck.conflicts[0].contratosConflitantes).toContain('LOC-2027-0102');
  });
});
