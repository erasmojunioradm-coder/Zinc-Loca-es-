import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useCustomersStore } from '../src/modules/clientes/customersStore';
import {
  NewRentalWizard,
  parseNonNegativeAmount,
  resolveInitialRentalStatus,
} from '../src/modules/locacao/NewRentalWizard';
import {
  PaymentPanelModal,
  validateAndBuildPaymentEntries,
} from '../src/modules/locacao/PaymentPanelModal';
import { useRentalsStore, validateRentalDates } from '../src/modules/locacao/rentalsStore';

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

describe('Tarefa 15 — Armadilhas em locação e pagamento (a–f)', () => {
  const prevStorage = globalThis.localStorage;
  let memory: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    memory = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: memory.storage,
    });
    useCustomersStore.getState().resetDemoCustomers();
    useRentalsStore.getState().resetDemoRentals();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: prevStorage,
    });
  });

  it('a) não confirma locação com pagamento parcial abaixo do sinal sem autorização explícita', () => {
    expect(resolveInitialRentalStatus('pendente', false)).toBe('aguardando_sinal');
    expect(resolveInitialRentalStatus('parcial', false)).toBe('aguardando_sinal');
    expect(resolveInitialRentalStatus('parcial', true)).toBe('confirmada');
    expect(resolveInitialRentalStatus('pendente', true)).toBe('confirmada');
    expect(resolveInitialRentalStatus('sinal_pago', false)).toBe('confirmada');
    expect(resolveInitialRentalStatus('pago', false)).toBe('confirmada');
  });

  it('b) e c) inicia NewRentalWizard sem cliente selecionado e sem frete de R$ 120,00', () => {
    const html = renderToStaticMarkup(
      React.createElement(NewRentalWizard, {
        actorName: 'Admin',
        onFinished: () => {},
        onNotify: () => {},
      })
    );

    expect(html).toContain('Selecione um cliente...');
    expect(html).toContain('Nenhum cliente');
    expect(html).not.toContain('120,00');
  });

  it('d) bloqueia devolução antes da retirada ou evento fora do intervalo na validação e na store', () => {
    expect(validateRentalDates('2026-12-20', '2026-12-21', '2026-12-19')).toMatch(/devolução/i);
    expect(validateRentalDates('2026-12-20', '2026-12-19', '2026-12-22')).toMatch(/evento/i);
    expect(validateRentalDates('2026-12-20', '2026-12-22', '2026-12-21')).toMatch(/devolução/i);
    expect(validateRentalDates('2026-12-20', '2026-12-20', '2026-12-20')).toBeNull();
    expect(validateRentalDates('2026-12-20', '2026-12-21', '2026-12-23')).toBeNull();

    const base = useRentalsStore.getState().rentals[0];
    const countBefore = useRentalsStore.getState().rentals.length;
    expect(() =>
      useRentalsStore.getState().createRental(
        {
          ...base,
          dataRetirada: '2026-12-25',
          dataEvento: '2026-12-26',
          dataDevolucaoPrevista: '2026-12-24',
        },
        'Admin'
      )
    ).toThrow(/devolução/i);
    expect(useRentalsStore.getState().rentals.length).toBe(countBefore);
  });

  it('e) bloqueia valores negativos em campos financeiros e impede pagar acima do saldo (único e dividido)', () => {
    expect(parseNonNegativeAmount('').cents).toBe(0);
    expect(parseNonNegativeAmount('').invalid).toBe(false);
    expect(parseNonNegativeAmount('150,50').cents).toBe(15050);
    expect(parseNonNegativeAmount('-10,00').invalid).toBe(true);
    expect(parseNonNegativeAmount('-10,00').error).toMatch(/negativo/i);
    expect(parseNonNegativeAmount('abc').invalid).toBe(true);

    // Pagamento único negativo
    const negRes = validateAndBuildPaymentEntries({
      referenceCode: 'LOC-1',
      today: '2026-12-22',
      objetivo: 'saldo',
      metodo: 'pix',
      firstMetodo: 'pix',
      secondMetodo: 'dinheiro',
      valorText: '-50,00',
      maxAmountCents: 10000,
    });
    expect(negRes.ok).toBe(false);

    // Pagamento único acima do saldo
    const overSingle = validateAndBuildPaymentEntries({
      referenceCode: 'LOC-1',
      today: '2026-12-22',
      objetivo: 'saldo',
      metodo: 'pix',
      firstMetodo: 'pix',
      secondMetodo: 'dinheiro',
      valorText: '150,00',
      maxAmountCents: 10000,
    });
    expect(overSingle.ok).toBe(false);
    if (!overSingle.ok) {
      expect(overSingle.error).toMatch(/ultrapassa o saldo/i);
    }

    // Pagamento dividido cuja soma ultrapassa o saldo
    const overSplit = validateAndBuildPaymentEntries({
      referenceCode: 'LOC-1',
      today: '2026-12-22',
      objetivo: 'saldo',
      metodo: 'dividido',
      firstMetodo: 'dinheiro',
      secondMetodo: 'debito',
      valorText: '70,00',
      secondValorText: '40,00',
      maxAmountCents: 10000,
    });
    expect(overSplit.ok).toBe(false);

    // Caução não fica limitada ao saldo da locação
    const caucaoRes = validateAndBuildPaymentEntries({
      referenceCode: 'LOC-1',
      today: '2026-12-22',
      objetivo: 'caucao',
      metodo: 'pix',
      firstMetodo: 'pix',
      secondMetodo: 'dinheiro',
      valorText: '500,00',
      maxAmountCents: 10000,
    });
    expect(caucaoRes.ok).toBe(true);
  });

  it('f) permite escolher a 1ª forma no pagamento dividido (não fixa Pix)', () => {
    const splitRes = validateAndBuildPaymentEntries({
      referenceCode: 'LOC-2',
      today: '2026-12-22',
      objetivo: 'total',
      metodo: 'dividido',
      firstMetodo: 'credito',
      secondMetodo: 'dinheiro',
      valorText: '300,00',
      secondValorText: '200,00',
      parcelas: 3,
      taxaCard: 4,
      maxAmountCents: 50000,
    });

    expect(splitRes.ok).toBe(true);
    if (splitRes.ok) {
      expect(splitRes.entries).toHaveLength(2);
      expect(splitRes.entries[0].metodo).toBe('credito');
      expect(splitRes.entries[0].valorCents).toBe(30000);
      expect(splitRes.entries[0].parcelas).toBe(3);
      expect(splitRes.entries[0].liquidoCents).toBe(28800);
      expect(splitRes.entries[1].metodo).toBe('dinheiro');
      expect(splitRes.entries[1].valorCents).toBe(20000);
    }

    const html = renderToStaticMarkup(
      React.createElement(PaymentPanelModal, {
        open: true,
        referenceCode: 'LOC-2',
        suggestedAmountCents: 60000,
        maxAmountCents: 50000,
        onClose: () => {},
        onConfirm: () => {},
        onNotify: () => {},
      })
    );
    expect(html).toContain('Saldo restante permitido');
    expect(html).toContain('500,00');
  });
});
