import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useStockStore } from '../src/modules/estoque/stockStore';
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

function readPersistedRental(map: Map<string, string>, rentalId: string) {
  const list = JSON.parse(map.get('locadecora_locacoes_v1') || '[]') as Array<{
    id: string;
    totalCents: number;
    saldoCents: number;
    cobrancaDanosCents: number;
    aditivosCents?: number;
    valorPagoCents: number;
    status: string;
  }>;
  return list.find((r) => r.id === rentalId)!;
}

describe('Tarefa 11 — Devolução preserva cobranças de termos aditivos', () => {
  const prevStorage = globalThis.localStorage;
  let memory: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    memory = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: memory.storage,
    });
    useCatalogStore.getState().resetDemoCatalog();
    useStockStore.getState().resetDemoStock();
    useRentalsStore.getState().resetDemoRentals();
    useAdvancedRentalsStore.getState().resetDemoAdvanced();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: prevStorage,
    });
  });

  it('mantém o valor do aditivo ao registrar devolução sem danos e grava em localStorage', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const baseTotal = rental.totalCents;
    const extraCents = 20000; // R$ 200,00

    useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'ajustar_valor',
        descricao: 'Taxa de aditivo de logística',
        manualDiffCents: extraCents,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );

    const afterAddendum = readPersistedRental(memory.map, rental.id);
    expect(afterAddendum.totalCents).toBe(baseTotal + extraCents);
    expect(afterAddendum.aditivosCents).toBe(extraCents);

    const conf = rental.itens.map((i) => ({
      lineId: i.id,
      okQty: i.quantidade,
      brokenQty: 0,
      lostQty: 0,
    }));

    const res = useRentalsStore.getState().performReturn(rental.id, conf, '', 'Erasmo');
    expect(res.totalDamagesCents).toBe(0);

    const persisted = readPersistedRental(memory.map, rental.id);
    expect(persisted.totalCents).toBe(baseTotal + extraCents);
    expect(persisted.saldoCents).toBe(Math.max(0, baseTotal + extraCents - rental.valorPagoCents));
    expect(persisted.cobrancaDanosCents).toBe(0);
  });

  it('soma danos da devolução sobre o total já com aditivo (sem descartar o aditivo)', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const baseTotal = rental.totalCents;
    const extraCents = 20000; // R$ 200,00
    const chairLine = rental.itens.find((i) => i.productId === 'prd-cad-001')!;

    useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'ajustar_valor',
        descricao: 'Aditivo de prazo extra',
        manualDiffCents: extraCents,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );

    const conf = rental.itens.map((i) =>
      i.id === chairLine.id
        ? { lineId: i.id, okQty: Math.max(0, i.quantidade - 1), brokenQty: 1, lostQty: 0 }
        : { lineId: i.id, okQty: i.quantidade, brokenQty: 0, lostQty: 0 }
    );

    const res = useRentalsStore
      .getState()
      .performReturn(rental.id, conf, '1 cadeira avariada', 'Erasmo');
    expect(res.totalDamagesCents).toBe(chairLine.valorReposicaoCents);

    const expectedTotal = baseTotal + extraCents + chairLine.valorReposicaoCents;
    const persisted = readPersistedRental(memory.map, rental.id);
    expect(persisted.totalCents).toBe(expectedTotal);
    expect(persisted.cobrancaDanosCents).toBe(chairLine.valorReposicaoCents);
    expect(persisted.saldoCents).toBe(Math.max(0, expectedTotal - rental.valorPagoCents));
    expect(persisted.status).toBe('devolvida');
  });

  it('preserva taxa de aditivo de prorrogação de devolução', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const baseTotal = rental.totalCents;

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
    expect(adt!.diferencaCents).toBeGreaterThan(0);

    const totalWithExtension = baseTotal + adt!.diferencaCents;
    const conf = rental.itens.map((i) => ({
      lineId: i.id,
      okQty: i.quantidade,
      brokenQty: 0,
      lostQty: 0,
    }));

    useRentalsStore.getState().performReturn(rental.id, conf, '', 'Erasmo');

    const persisted = readPersistedRental(memory.map, rental.id);
    expect(persisted.totalCents).toBe(totalWithExtension);
    expect(persisted.saldoCents).toBe(Math.max(0, totalWithExtension - rental.valorPagoCents));
  });

  it('preserva ajuste negativo aplicado via aditivo ao registrar devolução', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const baseTotal = rental.totalCents;
    const discountAdj = -10000; // -R$ 100,00

    useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'ajustar_valor',
        descricao: 'Abatimento negociado em aditivo',
        manualDiffCents: discountAdj,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );

    const conf = rental.itens.map((i) => ({
      lineId: i.id,
      okQty: i.quantidade,
      brokenQty: 0,
      lostQty: 0,
    }));

    useRentalsStore.getState().performReturn(rental.id, conf, '', 'Erasmo');

    const persisted = readPersistedRental(memory.map, rental.id);
    expect(persisted.totalCents).toBe(Math.max(0, baseTotal + discountAdj));
  });

  it('preserva locação antiga sem campo aditivosCents cujo total já inclui aditivo', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const chairLine = rental.itens.find((i) => i.productId === 'prd-cad-001')!;
    const legacyTotal = 120000; // R$ 1.200,00 (ex.: R$ 1.000 base + R$ 200 aditivo antigo)
    const legacyPaid = 100000;

    useRentalsStore.setState((s) => ({
      rentals: s.rentals.map((r) =>
        r.id === rental.id
          ? {
              ...r,
              aditivosCents: undefined,
              totalCents: legacyTotal,
              valorPagoCents: legacyPaid,
              saldoCents: legacyTotal - legacyPaid,
            }
          : r
      ),
    }));

    const conf = rental.itens.map((i) =>
      i.id === chairLine.id
        ? { lineId: i.id, okQty: Math.max(0, i.quantidade - 1), brokenQty: 1, lostQty: 0 }
        : { lineId: i.id, okQty: i.quantidade, brokenQty: 0, lostQty: 0 }
    );

    useRentalsStore.getState().performReturn(rental.id, conf, 'Avaria', 'Erasmo');

    const persisted = readPersistedRental(memory.map, rental.id);
    expect(persisted.totalCents).toBe(legacyTotal + chairLine.valorReposicaoCents);
    expect(persisted.saldoCents).toBe(
      legacyTotal + chairLine.valorReposicaoCents - legacyPaid
    );
  });

  it('não duplica valor de item adicionado por aditivo (acrescentar_item) na devolução', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const prod = useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!;
    const baseTotal = rental.totalCents;

    const adt = useAdvancedRentalsStore.getState().createAddendum(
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
    expect(adt).not.toBeNull();

    const updated = useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!;
    const expectedTotal = baseTotal + 5 * prod.valorLocacaoCents;
    expect(updated.totalCents).toBe(expectedTotal);

    const conf = updated.itens.map((i) => ({
      lineId: i.id,
      okQty: i.quantidade,
      brokenQty: 0,
      lostQty: 0,
    }));

    useRentalsStore.getState().performReturn(rental.id, conf, '', 'Erasmo');

    const persisted = readPersistedRental(memory.map, rental.id);
    expect(persisted.totalCents).toBe(expectedTotal);
  });

  it('remove danos antigos de totalCents e limpa aditivosCents ao duplicar locação', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const chairLine = rental.itens.find((i) => i.productId === 'prd-cad-001')!;
    const baseTotal = rental.totalCents;

    useRentalsStore.getState().performReturn(
      rental.id,
      rental.itens.map((i) =>
        i.id === chairLine.id
          ? { lineId: i.id, okQty: Math.max(0, i.quantidade - 1), brokenQty: 1, lostQty: 0 }
          : { lineId: i.id, okQty: i.quantidade, brokenQty: 0, lostQty: 0 }
      ),
      'Avaria',
      'Erasmo'
    );

    const copy = useRentalsStore.getState().duplicateRental(rental.id, 'Erasmo')!;
    expect(copy).not.toBeNull();
    expect(copy.cobrancaDanosCents).toBe(0);
    expect(copy.totalCents).toBe(baseTotal);
    expect(copy.saldoCents).toBe(baseTotal);
    expect(copy.aditivosCents).toBeUndefined();

    const persistedCopy = readPersistedRental(memory.map, copy.id);
    expect(persistedCopy.totalCents).toBe(baseTotal);
    expect(persistedCopy.saldoCents).toBe(baseTotal);
    expect(persistedCopy.cobrancaDanosCents).toBe(0);
  });
});
