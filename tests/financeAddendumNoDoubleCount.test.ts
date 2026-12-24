import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import {
  buildAllReceivables,
  useFinanceStore,
} from '../src/modules/financeiro/financeStore';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { usePdvStore } from '../src/modules/pdv/pdvStore';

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

describe('Tarefa 12 — Financeiro não conta o aditivo duas vezes', () => {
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
    useAdvancedRentalsStore.getState().resetDemoAdvanced();
    usePdvStore.getState().resetDemoPdv();
    useFinanceStore.getState().resetDemoFinance();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: prevStorage,
    });
  });

  it('soma de contas a receber é igual ao total do contrato após criar aditivo', () => {
    const rentalBefore = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const extraCents = 20000; // R$ 200,00

    const adt = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rentalBefore.id,
        tipo: 'ajustar_valor',
        descricao: 'Aditivo de montagem extra',
        manualDiffCents: extraCents,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    )!;
    expect(adt).not.toBeNull();

    const rentalAfter = useRentalsStore.getState().rentals.find((r) => r.id === rentalBefore.id)!;
    expect(rentalAfter.totalCents).toBe(rentalBefore.totalCents + extraCents);

    const recs = buildAllReceivables({
      rentals: [rentalAfter],
      addendums: [adt],
      sales: [],
      manualReceivables: [],
      linkedOverrides: {},
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-19',
    });

    const totalOriginal = recs.reduce((sum, r) => sum + r.valorOriginalCents, 0);
    const totalSaldo = recs.reduce((sum, r) => sum + r.saldoAbertoCents, 0);
    expect(recs.find((r) => r.id === `rec-adt-${adt.id}`)).toBeUndefined();
    expect(totalOriginal).toBe(rentalAfter.totalCents);
    expect(totalSaldo).toBe(rentalAfter.saldoCents);
  });

  it('respeita conta de aditivo já marcada como paga sem contar duas vezes', () => {
    const rentalBefore = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const extraCents = 20000;

    const adt = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rentalBefore.id,
        tipo: 'ajustar_valor',
        descricao: 'Aditivo já quitado no Financeiro',
        manualDiffCents: extraCents,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    )!;

    const rentalAfter = useRentalsStore.getState().rentals.find((r) => r.id === rentalBefore.id)!;

    const recs = buildAllReceivables({
      rentals: [rentalAfter],
      addendums: [adt],
      sales: [],
      manualReceivables: [],
      linkedOverrides: {
        [`rec-adt-${adt.id}`]: {
          statusOverride: 'pago',
          valorPagoExtraCents: extraCents,
          formaPagamento: 'pix',
          dataPagamento: '2026-12-22',
          contaId: 'acc-banco',
        },
      },
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-19',
    });

    const adtRec = recs.find((r) => r.id === `rec-adt-${adt.id}`)!;
    expect(adtRec).toBeDefined();
    expect(adtRec.status).toBe('pago');
    expect(adtRec.valorOriginalCents).toBe(extraCents);
    expect(adtRec.saldoAbertoCents).toBe(0);

    const totalOriginal = recs.reduce((sum, r) => sum + r.valorOriginalCents, 0);
    const totalSaldo = recs.reduce((sum, r) => sum + r.saldoAbertoCents, 0);
    expect(totalOriginal).toBe(rentalAfter.totalCents);
    expect(totalSaldo).toBe(Math.max(0, rentalAfter.saldoCents - extraCents));
  });

  it('respeita baixa parcial prévia em aditivo sem inflar o total', () => {
    const rentalBefore = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const extraCents = 20000;
    const partialPaid = 5000;

    const adt = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rentalBefore.id,
        tipo: 'ajustar_valor',
        descricao: 'Aditivo com pagamento parcial',
        manualDiffCents: extraCents,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    )!;

    const rentalAfter = useRentalsStore.getState().rentals.find((r) => r.id === rentalBefore.id)!;

    const recs = buildAllReceivables({
      rentals: [rentalAfter],
      addendums: [adt],
      sales: [],
      manualReceivables: [],
      linkedOverrides: {
        [`rec-adt-${adt.id}`]: {
          valorPagoExtraCents: partialPaid,
          formaPagamento: 'pix',
          dataPagamento: '2026-12-22',
        },
      },
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-19',
    });

    const adtRec = recs.find((r) => r.id === `rec-adt-${adt.id}`)!;
    expect(adtRec.valorPagoCents).toBe(partialPaid);
    expect(adtRec.saldoAbertoCents).toBe(extraCents - partialPaid);

    const totalOriginal = recs.reduce((sum, r) => sum + r.valorOriginalCents, 0);
    const totalSaldo = recs.reduce((sum, r) => sum + r.saldoAbertoCents, 0);
    expect(totalOriginal).toBe(rentalAfter.totalCents);
    expect(totalSaldo).toBe(Math.max(0, rentalAfter.saldoCents - partialPaid));
  });

  it('mantém soma exata após aditivo e devolução com danos', () => {
    const rentalBefore = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const chairLine = rentalBefore.itens.find((i) => i.productId === 'prd-cad-001')!;
    const extraCents = 20000;

    const adt = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rentalBefore.id,
        tipo: 'ajustar_valor',
        descricao: 'Aditivo pré-devolução',
        manualDiffCents: extraCents,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    )!;

    useRentalsStore.getState().performReturn(
      rentalBefore.id,
      rentalBefore.itens.map((i) =>
        i.id === chairLine.id
          ? { lineId: i.id, okQty: Math.max(0, i.quantidade - 1), brokenQty: 1, lostQty: 0 }
          : { lineId: i.id, okQty: i.quantidade, brokenQty: 0, lostQty: 0 }
      ),
      '1 avaria',
      'Erasmo'
    );

    const rentalAfter = useRentalsStore.getState().rentals.find((r) => r.id === rentalBefore.id)!;

    const recs = buildAllReceivables({
      rentals: [rentalAfter],
      addendums: [adt],
      sales: [],
      manualReceivables: [],
      linkedOverrides: {},
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-19',
    });

    const totalOriginal = recs.reduce((sum, r) => sum + r.valorOriginalCents, 0);
    expect(totalOriginal).toBe(rentalAfter.totalCents);
    expect(recs.find((r) => r.id === `rec-dan-${rentalAfter.id}`)?.valorOriginalCents).toBe(
      chairLine.valorReposicaoCents
    );
  });

  it('mantém aditivo estornado visível com saldo zero sem duplicar valor em aberto', () => {
    const rentalBefore = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const extraCents = 20000;

    const adt = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rentalBefore.id,
        tipo: 'ajustar_valor',
        descricao: 'Aditivo estornado',
        manualDiffCents: extraCents,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    )!;

    const rentalAfter = useRentalsStore.getState().rentals.find((r) => r.id === rentalBefore.id)!;

    const recs = buildAllReceivables({
      rentals: [rentalAfter],
      addendums: [adt],
      sales: [],
      manualReceivables: [],
      linkedOverrides: {
        [`rec-adt-${adt.id}`]: {
          statusOverride: 'estornado',
          valorPagoExtraCents: extraCents,
          motivoEstorno: 'Cancelado pelo cliente',
        },
      },
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-19',
    });

    const adtRec = recs.find((r) => r.id === `rec-adt-${adt.id}`)!;
    expect(adtRec.status).toBe('estornado');
    expect(adtRec.saldoAbertoCents).toBe(0);
    // Estornado não reduz o saldo devido da locação
    expect(recs.reduce((sum, r) => sum + r.saldoAbertoCents, 0)).toBe(rentalAfter.saldoCents);
    const rentalRecs = recs.filter((r) => r.id !== `rec-adt-${adt.id}`);
    expect(rentalRecs.reduce((sum, r) => sum + r.valorOriginalCents, 0)).toBe(rentalAfter.totalCents);
  });

  it('preserva aditivo legado não aplicado ao contrato e compara número exato sem falso positivo de prefixo', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const rentalWithSimilar = {
      ...rental,
      historico: [
        {
          id: 'rh-sim',
          dataHora: '22/12 10:00',
          usuario: 'Admin',
          acao: 'Aditivo ADT-2026-00010 (v2)',
          detalhe: 'Outro aditivo com prefixo parecido',
        },
        ...rental.historico,
      ],
    };

    const recs = buildAllReceivables({
      rentals: [rentalWithSimilar],
      addendums: [
        {
          id: 'adt-unapplied',
          numero: 'ADT-2026-0001',
          rentalId: rental.id,
          rentalNumero: rental.numero,
          clienteNome: rental.clienteNome,
          versaoContrato: 2,
          tipo: 'ajustar_valor',
          descricao: 'Aditivo legado não aplicado ao total da locação',
          diferencaCents: 15000,
          assinado: true,
          criadoEm: '22/12/2026 10:00',
          criadoPor: 'Admin',
        },
      ],
      sales: [],
      manualReceivables: [],
      linkedOverrides: {},
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-22',
    });

    expect(recs.find((r) => r.id === 'rec-adt-adt-unapplied')).toBeDefined();
  });
});
