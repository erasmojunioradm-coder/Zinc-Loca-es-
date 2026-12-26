import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TeamUser } from '../src/modules/acesso/types';
import { computeMonthlyDre } from '../src/modules/financeiro/financeCalculations';
import {
  buildAllPayables,
  computeSellerCommissions,
  useFinanceStore,
} from '../src/modules/financeiro/financeStore';
import type { CommissionPayout } from '../src/modules/financeiro/types';
import type { RentalContract } from '../src/modules/locacao/types';
import { usePdvStore } from '../src/modules/pdv/pdvStore';
import type { PdvSale } from '../src/modules/pdv/types';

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

function makeUser(overrides: Partial<TeamUser>): TeamUser {
  return {
    id: 'usr-1',
    nome: 'Ana Silva',
    email: 'ana@zinc.local',
    telefone: '(11) 99999-0001',
    cargo: 'Consultora',
    papelId: 'gerente',
    ativo: true,
    pinPdv: '1234',
    comissaoPercent: 10,
    senhaHash: 'h',
    demonstracao: false,
    ...overrides,
  };
}

function makeSale(overrides: Partial<PdvSale>): PdvSale {
  return {
    id: 'pdv-1',
    numero: 'PDV-2026-0001',
    dataHora: '15/12/2026 14:00',
    operador: 'Ana Silva',
    vendedor: 'Ana Silva',
    clienteNome: 'Cliente',
    itens: [],
    subtotalCents: 10000,
    descontoGeralCents: 0,
    totalCents: 10000,
    pagamentos: [{ metodo: 'dinheiro', valorCents: 10000 }],
    status: 'concluida',
    ...overrides,
  };
}

function makeRental(overrides: Partial<RentalContract>): RentalContract {
  return {
    id: 'loc-1',
    numero: 'LOC-2026-0001',
    clienteId: 'cli-1',
    clienteNome: 'Cliente Locação',
    clienteTelefone: '(11) 99999-0000',
    clienteDeRisco: false,
    autorizadosResumo: '',
    eventoTipo: 'Festa',
    convidados: 20,
    dataRetirada: '2026-12-10',
    horaRetirada: '09:00',
    dataEvento: '2026-12-15',
    horaEvento: '18:00',
    dataDevolucaoPrevista: '2026-12-16',
    horaDevolucao: '12:00',
    janelaEntrega: '09:00-12:00',
    localEvento: 'Salão',
    enderecoEntrega: 'Rua A, 1',
    equipeResponsavel: 'Equipe',
    itens: [],
    subtotalCents: 50000,
    descontoCents: 0,
    freteCents: 0,
    montagemCents: 0,
    taxaUrgenciaCents: 0,
    caucaoCents: 0,
    cobrancaDanosCents: 0,
    totalCents: 50000,
    sinalPercent: 40,
    sinalSugeridoCents: 20000,
    valorPagoCents: 50000,
    saldoCents: 0,
    vencimentoSaldo: '2026-12-10',
    status: 'confirmada',
    statusPagamento: 'pago',
    contratoAssinado: false,
    pagamentos: [],
    historico: [],
    criadoEm: '2026-12-01T12:00:00.000Z',
    atualizadoEm: '2026-12-01T12:00:00.000Z',
    demonstracao: false,
    ...overrides,
  };
}

describe('Tarefa 13 — Comissão filtra mês e identifica vendedor por ID ou nome completo', () => {
  const prevStorage = globalThis.localStorage;
  let memory: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    memory = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: memory.storage,
    });
    usePdvStore.getState().resetDemoPdv();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: prevStorage,
    });
  });

  it('retorna comissão zero em um mês sem vendas mesmo havendo vendas em outros meses', () => {
    const ana = makeUser({ id: 'usr-ana', nome: 'Ana Silva', comissaoPercent: 10 });
    const sales = [
      makeSale({ id: 's-nov', numero: 'PDV-2026-0001', criadoEmIso: '2026-11-20T12:00:00.000Z', totalCents: 30000 }),
      makeSale({ id: 's-dec', numero: 'PDV-2026-0002', dataHora: '10/12 11:00', totalCents: 50000 }),
      makeSale({ id: 's-jan', numero: 'PDV-2027-0001', dataHora: '05/01/2027 09:00', totalCents: 20000 }),
    ];

    const oct = computeSellerCommissions({
      monthPrefix: '2026-10',
      users: [ana],
      sales,
      rentals: [],
      paidCommissions: [],
    });
    expect(oct).toHaveLength(1);
    expect(oct[0].baseVendasCents).toBe(0);
    expect(oct[0].comissaoCents).toBe(0);

    const dec = computeSellerCommissions({
      monthPrefix: '2026-12',
      users: [ana],
      sales,
      rentals: [],
      paidCommissions: [],
    });
    expect(dec[0].baseVendasCents).toBe(50000);
    expect(dec[0].comissaoCents).toBe(5000);
  });

  it('não mistura comissões de vendedores com o mesmo primeiro nome', () => {
    const anaSilva = makeUser({ id: 'usr-ana-1', nome: 'Ana Silva', comissaoPercent: 10 });
    const anaCosta = makeUser({ id: 'usr-ana-2', nome: 'Ana Costa', comissaoPercent: 5 });

    const sales = [
      makeSale({ id: 's-1', vendedor: 'Ana Silva', dataHora: '10/12/2026 10:00', totalCents: 20000 }),
      makeSale({ id: 's-2', vendedor: 'Ana Costa', dataHora: '11/12/2026 10:00', totalCents: 40000 }),
    ];
    const rentals = [
      makeRental({
        id: 'r-1',
        dataEvento: '2026-12-20',
        valorPagoCents: 10000,
        historico: [{ id: 'h-1', dataHora: '10/12 10:00', usuario: 'Ana Silva', acao: 'Criada', detalhe: '' }],
      }),
    ];

    const res = computeSellerCommissions({
      monthPrefix: '2026-12',
      users: [anaSilva, anaCosta],
      sales,
      rentals,
      paidCommissions: [],
    });

    const cSilva = res.find((r) => r.userId === 'usr-ana-1')!;
    const cCosta = res.find((r) => r.userId === 'usr-ana-2')!;
    expect(cSilva.baseVendasCents).toBe(30000); // 200 PDV + 100 locação
    expect(cSilva.comissaoCents).toBe(3000);
    expect(cCosta.baseVendasCents).toBe(40000); // apenas 400 PDV
    expect(cCosta.comissaoCents).toBe(2000);
  });

  it('identifica vendedor por vendedorId mesmo se o nome exibido divergir ou for duplicado', () => {
    const maria1 = makeUser({ id: 'usr-m1', nome: 'Maria Souza', comissaoPercent: 10 });
    const maria2 = makeUser({ id: 'usr-m2', nome: 'Maria Souza', comissaoPercent: 10 });

    const sales = [
      makeSale({
        id: 's-id-1',
        vendedor: 'Maria Souza',
        vendedorId: 'usr-m2',
        criadoEmIso: '2026-12-12T12:00:00.000Z',
        totalCents: 80000,
      }),
    ];

    const res = computeSellerCommissions({
      monthPrefix: '2026-12',
      users: [maria1, maria2],
      sales,
      rentals: [],
      paidCommissions: [],
    });

    expect(res.find((r) => r.userId === 'usr-m1')!.baseVendasCents).toBe(0);
    expect(res.find((r) => r.userId === 'usr-m2')!.baseVendasCents).toBe(80000);
  });

  it('não recalcula nem altera comissões já pagas e preserva as de usuários desativados', () => {
    const active = makeUser({ id: 'usr-a', nome: 'Carlos Mendes', comissaoPercent: 20 });
    const inactive = makeUser({
      id: 'usr-i',
      nome: 'Beatriz Alves',
      ativo: false,
      comissaoPercent: 0,
    });

    const paidActive: CommissionPayout = {
      id: 'com-usr-a-2026-12',
      userId: 'usr-a',
      userNome: 'Carlos Mendes',
      periodoMes: '2026-12',
      baseVendasCents: 10000,
      percentual: 5,
      comissaoCents: 500,
      status: 'pago',
      dataPagamento: '2026-12-20',
      contaId: 'acc-banco',
    };
    const paidInactive: CommissionPayout = {
      id: 'com-usr-i-2026-12',
      userId: 'usr-i',
      userNome: 'Beatriz Alves',
      periodoMes: '2026-12',
      baseVendasCents: 20000,
      percentual: 10,
      comissaoCents: 2000,
      status: 'pago',
      dataPagamento: '2026-12-18',
      contaId: 'acc-banco',
    };

    const res = computeSellerCommissions({
      monthPrefix: '2026-12',
      users: [active, inactive],
      sales: [
        makeSale({
          id: 's-late',
          vendedorId: 'usr-a',
          vendedor: 'Carlos Mendes',
          criadoEmIso: '2026-12-25T12:00:00.000Z',
          totalCents: 999900,
        }),
      ],
      rentals: [],
      paidCommissions: [paidActive, paidInactive],
    });

    const rActive = res.find((r) => r.userId === 'usr-a')!;
    expect(rActive).toEqual(paidActive);

    const rInactive = res.find((r) => r.userId === 'usr-i')!;
    expect(rInactive).toEqual(paidInactive);
  });

  it('grava vendedorId no localStorage ao finalizar venda no PDV', () => {
    usePdvStore.getState().openRegister(0, 'Ana Silva');
    const saleRes = usePdvStore.getState().completeSale({
      operador: 'Ana Silva',
      vendedor: 'Ana Silva',
      vendedorId: 'usr-ana-1',
      clienteNome: 'Cliente Balcão',
      itens: [
        {
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Item',
          quantidade: 1,
          valorUnitarioCents: 1000,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 1000 }],
    });
    expect(saleRes.ok).toBe(true);

    const saved = JSON.parse(memory.map.get('locadecora_pdv_v1') || '{}') as {
      sales: Array<{ id: string; vendedorId?: string }>;
    };
    const persisted = saved.sales.find((s) => s.id === saleRes.sale!.id)!;
    expect(persisted.vendedorId).toBe('usr-ana-1');
  });

  it('retorna lista vazia quando monthPrefix está vazio ou inválido', () => {
    const ana = makeUser({ id: 'usr-ana', nome: 'Ana Silva', comissaoPercent: 10 });
    const rentals = [makeRental({ id: 'r-1', dataEvento: '2026-12-20', valorPagoCents: 10000 })];
    expect(
      computeSellerCommissions({
        monthPrefix: '',
        users: [ana],
        sales: [],
        rentals,
        paidCommissions: [],
      })
    ).toEqual([]);
    expect(
      computeSellerCommissions({
        monthPrefix: '2026',
        users: [ana],
        sales: [],
        rentals,
        paidCommissions: [],
      })
    ).toEqual([]);
  });

  it('impede pagar a mesma comissão duas vezes e não desconta duas vezes no DRE', () => {
    useFinanceStore.getState().resetDemoFinance();
    const month = '2026-12';
    const comm: CommissionPayout = {
      id: 'com-usr-ana-2026-12',
      userId: 'usr-ana',
      userNome: 'Ana Silva',
      periodoMes: month,
      baseVendasCents: 50000,
      percentual: 10,
      comissaoCents: 5000,
      status: 'pendente',
    };

    const paysBefore = useFinanceStore.getState().payables.length;
    useFinanceStore.getState().payCommission(comm, 'acc-banco', 'Admin');
    const paidFirst = useFinanceStore.getState().paidCommissions[0];
    expect(useFinanceStore.getState().payables.length).toBe(paysBefore + 1);

    // Segunda tentativa com valor alterado não deve sobrescrever nem duplicar conta a pagar
    useFinanceStore
      .getState()
      .payCommission({ ...comm, comissaoCents: 99999 }, 'acc-banco', 'Admin');
    expect(useFinanceStore.getState().payables.length).toBe(paysBefore + 1);
    expect(
      useFinanceStore
        .getState()
        .paidCommissions.find((c) => c.userId === 'usr-ana' && c.periodoMes === month)
    ).toEqual(paidFirst);

    // DRE não pode somar pag-com-* em despesasAdministrativasCents e em comissoesCents ao mesmo tempo
    const createdPayable = useFinanceStore
      .getState()
      .payables.find((p) => p.id.startsWith('pag-com-'))!;
    const dre = computeMonthlyDre({
      monthPrefix: createdPayable.vencimento.slice(0, 7),
      receivables: [],
      payables: buildAllPayables([createdPayable], createdPayable.vencimento),
      commissionsCents: 5000,
    });
    expect(dre.despesasAdministrativasCents).toBe(0);
    expect(dre.comissoesCents).toBe(5000);
    expect(dre.resultadoLiquidoCents).toBe(-5000);
  });
});
