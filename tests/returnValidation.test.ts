import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useStockStore } from '../src/modules/estoque/stockStore';
import { RentalOperationsModal } from '../src/modules/locacao/RentalOperationsModal';
import { useRentalsStore, validateReturnConference } from '../src/modules/locacao/rentalsStore';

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

describe('Tarefa 14 — Validação de quantidades e bloqueio de devolução duplicada', () => {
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
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: prevStorage,
    });
  });

  it('rejeita 500 peças quebradas de um item com 2 retiradas sem cobrar nem alterar estoque/manutenção', () => {
    const base = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const item = { ...base.itens[0], quantidade: 2, checkedOutQty: 2 };
    const testRental = {
      ...base,
      id: 'loc-qty-test',
      status: 'na_rua' as const,
      itens: [item],
    };
    useRentalsStore.setState((s) => ({ rentals: [testRental, ...s.rentals] }));

    const maintBefore = useStockStore.getState().maintenanceOrders.length;
    const stockBefore = useCatalogStore.getState().items.find((p) => p.id === item.productId)!.estoqueTotal;

    const res = useRentalsStore.getState().performReturn(
      testRental.id,
      [{ lineId: item.id, okQty: 0, brokenQty: 500, lostQty: 0 }],
      'Erro de digitação',
      'Marcos'
    );

    expect(res.ok).toBe(false);
    expect(res.totalDamagesCents).toBe(0);
    expect(res.error).toMatch(/ultrapassa/i);

    const after = useRentalsStore.getState().rentals.find((r) => r.id === testRental.id)!;
    expect(after.cobrancaDanosCents).toBe(0);
    expect(after.totalCents).toBe(testRental.totalCents);
    expect(after.status).toBe('na_rua');
    expect(useStockStore.getState().maintenanceOrders.length).toBe(maintBefore);
    expect(useCatalogStore.getState().items.find((p) => p.id === item.productId)!.estoqueTotal).toBe(stockBefore);
  });

  it('rejeita quantidades negativas, decimais, NaN e soma acima do retirado', () => {
    const base = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const rental = {
      ...base,
      status: 'na_rua' as const,
      itens: [{ ...base.itens[0], quantidade: 2, checkedOutQty: 2 }],
    };
    const id = rental.itens[0].id;

    expect(
      validateReturnConference(rental, [{ lineId: id, okQty: -1, brokenQty: 0, lostQty: 0 }]).ok
    ).toBe(false);
    expect(
      validateReturnConference(rental, [{ lineId: id, okQty: 1, brokenQty: 1.5, lostQty: 0 }]).ok
    ).toBe(false);
    expect(
      validateReturnConference(rental, [{ lineId: id, okQty: Number.NaN, brokenQty: 0, lostQty: 0 }]).ok
    ).toBe(false);
    expect(
      validateReturnConference(rental, [{ lineId: id, okQty: 1, brokenQty: 1, lostQty: 1 }]).ok
    ).toBe(false);
    expect(
      validateReturnConference(rental, [{ lineId: id, okQty: 1, brokenQty: 1, lostQty: 0 }]).ok
    ).toBe(true);
  });

  it('rejeita validação atomicamente quando o 2º item é inválido (sem efeito colateral no 1º item)', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const [line1, line2] = rental.itens;
    const maintBefore = useStockStore.getState().maintenanceOrders.length;

    const res = useRentalsStore.getState().performReturn(
      rental.id,
      [
        { lineId: line1.id, okQty: line1.checkedOutQty - 1, brokenQty: 1, lostQty: 0 },
        { lineId: line2.id, okQty: 0, brokenQty: 999, lostQty: 0 },
      ],
      'Teste atômico',
      'Marcos'
    );

    expect(res.ok).toBe(false);
    expect(useStockStore.getState().maintenanceOrders.length).toBe(maintBefore);
    expect(useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!.status).toBe('na_rua');
  });

  it('bloqueia linha duplicada na mesma conferência e impede registrar a devolução duas vezes', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const [line1, line2] = rental.itens;

    const dupLineRes = useRentalsStore.getState().performReturn(
      rental.id,
      [
        { lineId: line1.id, okQty: 1, brokenQty: 0, lostQty: 0 },
        { lineId: line1.id, okQty: 1, brokenQty: 0, lostQty: 0 },
      ],
      '',
      'Marcos'
    );
    expect(dupLineRes.ok).toBe(false);

    const first = useRentalsStore.getState().performReturn(
      rental.id,
      [
        { lineId: line1.id, okQty: line1.checkedOutQty - 1, brokenQty: 1, lostQty: 0 },
        { lineId: line2.id, okQty: line2.checkedOutQty, brokenQty: 0, lostQty: 0 },
      ],
      '1 avaria',
      'Marcos'
    );
    expect(first.ok).toBe(true);
    const maintAfterFirst = useStockStore.getState().maintenanceOrders.length;
    const totalAfterFirst = useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!.totalCents;

    const second = useRentalsStore.getState().performReturn(
      rental.id,
      [
        { lineId: line1.id, okQty: 0, brokenQty: 1, lostQty: 0 },
        { lineId: line2.id, okQty: line2.checkedOutQty, brokenQty: 0, lostQty: 0 },
      ],
      'Tentativa duplicada',
      'Marcos'
    );
    expect(second.ok).toBe(false);
    expect(second.error).toMatch(/já foi registrada/i);
    expect(useStockStore.getState().maintenanceOrders.length).toBe(maintAfterFirst);
    expect(useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!.totalCents).toBe(
      totalAfterFirst
    );
  });

  it('renderiza RentalOperationsModal com limites max/step/min e bloqueia locação já devolvida', () => {
    const base = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const openRental = {
      ...base,
      status: 'na_rua' as const,
      itens: [{ ...base.itens[0], quantidade: 2, checkedOutQty: 2 }],
    };

    const openHtml = renderToStaticMarkup(
      React.createElement(RentalOperationsModal, {
        mode: 'devolucao',
        rental: openRental,
        onClose: () => {},
        onCheckout: () => {},
        onReturn: () => {},
      })
    );
    expect(openHtml).toContain('(retirado: 2)');
    expect(openHtml).toContain('max="2"');
    expect(openHtml).toContain('min="0"');
    expect(openHtml).toContain('step="1"');

    const alreadyReturnedHtml = renderToStaticMarkup(
      React.createElement(RentalOperationsModal, {
        mode: 'devolucao',
        rental: { ...openRental, status: 'devolvida' },
        onClose: () => {},
        onCheckout: () => {},
        onReturn: () => {},
      })
    );
    expect(alreadyReturnedHtml).toMatch(/já foi registrada/i);
    expect(alreadyReturnedHtml).toMatch(/disabled=""[^>]*>.*Concluir devolução/i);
  });

  it('impede performCheckout de reabrir locação devolvida, finalizada ou cancelada', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const okRes = useRentalsStore.getState().performReturn(
      rental.id,
      rental.itens.map((i) => ({
        lineId: i.id,
        okQty: i.checkedOutQty,
        brokenQty: 0,
        lostQty: 0,
      })),
      '',
      'Marcos'
    );
    expect(okRes.ok).toBe(true);
    const statusAfterReturn = useRentalsStore
      .getState()
      .rentals.find((r) => r.id === rental.id)!.status;
    expect(['devolvida', 'finalizada']).toContain(statusAfterReturn);

    useRentalsStore.getState().performCheckout(rental.id, 'Cliente', true, 'Marcos');
    expect(useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!.status).toBe(
      statusAfterReturn
    );

    const retryReturn = useRentalsStore.getState().performReturn(
      rental.id,
      rental.itens.map((i) => ({ lineId: i.id, okQty: 0, brokenQty: 1, lostQty: 0 })),
      'Tentativa',
      'Marcos'
    );
    expect(retryReturn.ok).toBe(false);
  });

  it('mantém statusPagamento como pendente após devolução quando nada foi pago', () => {
    const base = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const unpaidRental = {
      ...base,
      id: 'loc-unpaid-ret',
      status: 'na_rua' as const,
      valorPagoCents: 0,
      saldoCents: base.totalCents,
      statusPagamento: 'pendente' as const,
      pagamentos: [],
      itens: base.itens.map((i) => ({ ...i, checkedOutQty: i.quantidade })),
    };
    useRentalsStore.setState((s) => ({ rentals: [unpaidRental, ...s.rentals] }));

    const res = useRentalsStore.getState().performReturn(
      unpaidRental.id,
      unpaidRental.itens.map((i) => ({
        lineId: i.id,
        okQty: i.checkedOutQty,
        brokenQty: 0,
        lostQty: 0,
      })),
      '',
      'Marcos'
    );
    expect(res.ok).toBe(true);

    const after = useRentalsStore.getState().rentals.find((r) => r.id === unpaidRental.id)!;
    expect(after.status).toBe('devolvida');
    expect(after.statusPagamento).toBe('pendente');
  });
});
