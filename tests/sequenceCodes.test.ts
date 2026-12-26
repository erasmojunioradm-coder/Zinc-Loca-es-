import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_COMPANY_INFO, DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';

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

describe('Tarefa 8 · Numeração por ano atual e sem repetição após remoção', () => {
  const originalLocalStorage = globalThis.localStorage;
  let resetHeadlessMode: (() => void) | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
    resetHeadlessMode = null;
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    resetHeadlessMode?.();
    resetHeadlessMode = null;
    vi.useRealTimers();
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  });

  it('simula 02/01/2027: gera LOC, ORC, CTR, PDV, ADT e OS com ano 2027 sem renumerar registros de 2026 no localStorage', async () => {
    vi.setSystemTime(new Date(2027, 0, 2, 10, 30, 0));

    const { setHeadlessTestModeForTests } = await import('../src/modules/acesso/permissions');
    setHeadlessTestModeForTests(true);
    resetHeadlessMode = () => setHeadlessTestModeForTests(false);
    const { useRentalsStore } = await import('../src/modules/locacao/rentalsStore');
    const { useQuotesStore } = await import('../src/modules/orcamentos/quotesStore');
    const { useContractsStore } = await import('../src/modules/contratos/contractsStore');
    const { usePdvStore } = await import('../src/modules/pdv/pdvStore');
    const { useAdvancedRentalsStore } = await import('../src/modules/locacao/advanced/advancedStore');
    const { useStockStore } = await import('../src/modules/estoque/stockStore');

    const rentalsBefore2026 = useRentalsStore
      .getState()
      .rentals.filter((r) => r.numero.startsWith('LOC-2026-'))
      .map((r) => ({ id: r.id, numero: r.numero }));
    const quotesBefore2026 = useQuotesStore
      .getState()
      .quotes.filter((q) => q.numero.startsWith('ORC-2026-'))
      .map((q) => ({ id: q.id, numero: q.numero }));
    const osBefore2026 = useStockStore
      .getState()
      .maintenanceOrders.filter((o) => o.codigo.startsWith('OS-2026-'))
      .map((o) => ({ id: o.id, codigo: o.codigo }));

    // 1. LOC em 02/01/2027
    const newRental = useRentalsStore.getState().createRental(
      {
        clienteId: 'cli-1',
        clienteNome: 'Cliente Ano Novo',
        clienteTelefone: '(11) 99999-0000',
        clienteDeRisco: false,
        autorizadosResumo: 'Titular',
        eventoTipo: 'Aniversário',
        convidados: 40,
        dataRetirada: '2027-01-10',
        horaRetirada: '09:00',
        dataEvento: '2027-01-11',
        horaEvento: '18:00',
        dataDevolucaoPrevista: '2027-01-12',
        horaDevolucao: '14:00',
        janelaEntrega: '09:00 às 12:00',
        localEvento: 'Salão 2027',
        enderecoEntrega: 'Rua A, 10',
        equipeResponsavel: 'Equipe A',
        itens: [
          {
            id: 'li-t1',
            productId: 'prd-cad-001',
            codigo: 'CAD-001',
            nome: 'Cadeira Tiffany Branca',
            tipo: 'produto',
            quantidade: 10,
            valorUnitarioCents: 1400,
            valorReposicaoCents: 18500,
            checkedOutQty: 0,
            returnedOkQty: 0,
            returnedBrokenQty: 0,
            returnedLostQty: 0,
          },
        ],
        subtotalCents: 14000,
        descontoCents: 0,
        freteCents: 0,
        montagemCents: 0,
        taxaUrgenciaCents: 0,
        caucaoCents: 0,
        cobrancaDanosCents: 0,
        totalCents: 14000,
        sinalPercent: 50,
        sinalSugeridoCents: 7000,
        valorPagoCents: 0,
        saldoCents: 14000,
        vencimentoSaldo: '2027-01-10',
        status: 'confirmada',
        statusPagamento: 'pendente',
        contratoAssinado: false,
        pagamentos: [],
      },
      'Erasmo'
    );
    expect(newRental.numero).toBe('LOC-2027-0001');

    const dupRental = useRentalsStore.getState().duplicateRental(newRental.id, 'Erasmo');
    expect(dupRental?.numero).toBe('LOC-2027-0002');

    // 2. ORC em 02/01/2027
    const newQuote = useQuotesStore.getState().createQuote({
      clienteId: 'cli-1',
      clienteNome: 'Cliente Orçamento 2027',
      clienteTelefone: '(11) 99999-1111',
      eventoTipo: 'Casamento',
      convidados: 80,
      localEvento: 'Espaço 2027',
      dataRetirada: '2027-02-01',
      dataEvento: '2027-02-02',
      dataDevolucaoPrevista: '2027-02-04',
      validadeAte: '2027-01-15',
      atendente: 'Ana',
      itens: [
        {
          id: 'qi-t1',
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Cadeira Tiffany Branca',
          tipo: 'produto',
          quantidade: 10,
          valorUnitarioCents: 1400,
          valorReposicaoCents: 18500,
        },
      ],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: '',
    });
    expect(newQuote.numero).toBe('ORC-2027-0001');

    const dupQuote = useQuotesStore.getState().duplicateQuote(newQuote.id);
    expect(dupQuote?.numero).toBe('ORC-2027-0002');

    // 3. CTR em 02/01/2027
    const newContract = useContractsStore
      .getState()
      .generateFromRental(newRental, 'entrega_montagem', DEFAULT_COMPANY_INFO, undefined, DEFAULT_RENTAL_RULES, 'Erasmo');
    expect(newContract.numero).toBe('CTR-2027-0001');

    // 4. PDV em 02/01/2027
    usePdvStore.getState().openRegister(10000, 'Erasmo');
    const saleRes = usePdvStore.getState().completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente Balcão',
      itens: [
        {
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Cadeira Tiffany Branca',
          quantidade: 1,
          valorUnitarioCents: 1400,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 1400 }],
    });
    expect(saleRes.ok).toBe(true);
    expect(saleRes.sale?.numero).toBe('PDV-2027-0001');

    // 5. ADT em 02/01/2027
    const addendum = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: newRental.id,
        tipo: 'prorrogar_devolucao',
        descricao: 'Prorrogação 2027',
        novaDataDevolucao: '2027-01-13',
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );
    expect(addendum?.numero).toBe('ADT-2027-0001');

    // 6. OS em 02/01/2027
    const order = useStockStore.getState().sendToMaintenance(
      {
        productId: 'prd-cad-001',
        produtoNome: 'Cadeira Tiffany Branca',
        quantidade: 2,
        tipo: 'conserto',
        responsavel: 'Oficina',
        prazo: '2027-01-05',
        custoCents: 5000,
        observacao: 'Ajuste',
      },
      'Erasmo'
    );
    expect(order.codigo).toBe('OS-2027-001');

    // Confirma no localStorage que antigos de 2026 NÃO foram renumerados e os de 2027 foram salvos
    const savedRentals = JSON.parse(localStorage.getItem('locadecora_locacoes_v1') || '[]') as Array<{
      id: string;
      numero: string;
    }>;
    for (const old of rentalsBefore2026) {
      expect(savedRentals.find((r) => r.id === old.id)?.numero).toBe(old.numero);
    }
    expect(savedRentals.some((r) => r.numero === 'LOC-2027-0001')).toBe(true);
    expect(savedRentals.some((r) => r.numero === 'LOC-2027-0002')).toBe(true);

    const savedQuotes = JSON.parse(localStorage.getItem('locadecora_orcamentos_v1') || '[]') as Array<{
      id: string;
      numero: string;
    }>;
    for (const old of quotesBefore2026) {
      expect(savedQuotes.find((q) => q.id === old.id)?.numero).toBe(old.numero);
    }
    expect(savedQuotes.some((q) => q.numero === 'ORC-2027-0001')).toBe(true);

    const savedContracts = JSON.parse(localStorage.getItem('locadecora_contratos_v1') || '{}') as {
      contracts?: Array<{ numero: string }>;
    };
    expect(savedContracts.contracts?.some((c) => c.numero === 'CTR-2027-0001')).toBe(true);

    const savedPdv = JSON.parse(localStorage.getItem('locadecora_pdv_v1') || '{}') as {
      sales?: Array<{ numero: string }>;
    };
    expect(savedPdv.sales?.some((s) => s.numero === 'PDV-2027-0001')).toBe(true);

    const savedAdv = JSON.parse(localStorage.getItem('locadecora_locacao_avancada_v1') || '{}') as {
      addendums?: Array<{ numero: string }>;
    };
    expect(savedAdv.addendums?.some((a) => a.numero === 'ADT-2027-0001')).toBe(true);

    const savedStock = JSON.parse(localStorage.getItem('locadecora_estoque_v1') || '{}') as {
      maintenanceOrders?: Array<{ id: string; codigo: string }>;
    };
    for (const old of osBefore2026) {
      expect(savedStock.maintenanceOrders?.find((o) => o.id === old.id)?.codigo).toBe(old.codigo);
    }
    expect(savedStock.maintenanceOrders?.some((o) => o.codigo === 'OS-2027-001')).toBe(true);
  });

  it('nunca repete números de ORC, PDV, ADT, OS, LOC e CTR depois da remoção de registros em localStorage', async () => {
    vi.setSystemTime(new Date(2027, 0, 2, 11, 0, 0));

    // Simula que registros intermediários/anteriores foram removidos do localStorage:
    // Em orcamentos havia 0001 e 0005, mas 0001..0004 sumiram (sobraram 2 itens com 0002 e 0005)
    localStorage.setItem(
      'locadecora_orcamentos_v1',
      JSON.stringify([
        {
          id: 'orc-keep-5',
          numero: 'ORC-2027-0005',
          versao: 1,
          clienteId: 'cli-1',
          clienteNome: 'Cliente 5',
          clienteTelefone: '(11) 99999-0005',
          eventoTipo: 'Festa',
          convidados: 20,
          localEvento: 'Salão',
          dataRetirada: '2027-01-10',
          dataEvento: '2027-01-11',
          dataDevolucaoPrevista: '2027-01-12',
          validadeAte: '2027-01-08',
          atendente: 'Ana',
          itens: [],
          subtotalCents: 0,
          freteCents: 0,
          descontoCents: 0,
          totalCents: 0,
          sinalPercent: 50,
          mostrarValorUnitario: true,
          opcoesProposta: [],
          status: 'rascunho',
          observacoes: '',
          criadoEm: '2027-01-01',
          atualizadoEm: '2027-01-01',
        },
      ])
    );

    // PDV: venda 0001 removida, só restou PDV-2027-0002 (length = 1; antigo código geraria PDV-2026-0002!)
    localStorage.setItem(
      'locadecora_pdv_v1',
      JSON.stringify({
        register: {
          id: 'cx-1',
          operador: 'Erasmo',
          abertoEm: '02/01 09:00',
          valorInicialCents: 10000,
          status: 'aberto',
          movimentos: [],
        },
        sales: [
          {
            id: 'pdv-2',
            numero: 'PDV-2027-0002',
            dataHora: '02/01 10:00',
            operador: 'Erasmo',
            vendedor: 'Erasmo',
            clienteNome: 'Maria',
            itens: [],
            subtotalCents: 1400,
            descontoGeralCents: 0,
            totalCents: 1400,
            pagamentos: [{ metodo: 'dinheiro', valorCents: 1400 }],
            status: 'concluida',
          },
        ],
        suspended: [],
        pastRegisters: [],
      })
    );

    // ADT: aditivo 0001 removido, só restou ADT-2027-0002 (length = 1)
    localStorage.setItem(
      'locadecora_locacao_avancada_v1',
      JSON.stringify({
        addendums: [
          {
            id: 'adt-2',
            numero: 'ADT-2027-0002',
            rentalId: 'loc-148',
            rentalNumero: 'LOC-2026-0148',
            clienteNome: 'Grupo Horizon Corporativo',
            versaoContrato: 2,
            tipo: 'ajustar_valor',
            descricao: 'Anterior',
            diferencaCents: 0,
            assinado: false,
            criadoEm: '02/01 09:00',
            criadoPor: 'Erasmo',
          },
        ],
        optionHolds: [],
        waitlist: [],
        venues: [],
        damageRules: [],
      })
    );

    // OS: havia OS-2027-015 (anteriores removidas, length = 1)
    localStorage.setItem(
      'locadecora_estoque_v1',
      JSON.stringify({
        allocations: [],
        onStreet: [],
        movements: [],
        maintenanceOrders: [
          {
            id: 'os-15',
            codigo: 'OS-2027-015',
            productId: 'prd-cad-001',
            produtoNome: 'Cadeira Tiffany Branca',
            quantidade: 1,
            tipo: 'conserto',
            responsavel: 'Oficina',
            prazo: '2027-01-05',
            custoCents: 1000,
            status: 'pendente',
            observacao: '',
            criadoEm: '2027-01-01',
          },
        ],
        inventorySessions: [],
        cyclicSchedules: [],
        lostDemand: [],
        replenishments: [],
        locations: [],
        thirdPartyItems: [],
      })
    );

    // CTR: CTR-2027-0004 existente (anteriores removidos, length = 1)
    localStorage.setItem(
      'locadecora_contratos_v1',
      JSON.stringify({
        templates: [],
        contracts: [
          {
            id: 'ctr-4',
            numero: 'CTR-2027-0004',
            versao: 1,
            rentalId: 'loc-outro',
            rentalNumero: 'LOC-2027-0004',
            templateId: 'tpl-1',
            templateKind: 'entrega_montagem',
            templateNome: 'Padrão',
            status: 'rascunho',
            clienteNome: 'Outro',
            clienteDocumento: '000',
            clienteTelefone: '000',
            totalCents: 1000,
            sinalCents: 500,
            saldoCents: 500,
            caucaoCents: 0,
            dataRetirada: '2027-01-05',
            dataEvento: '2027-01-06',
            dataDevolucaoPrevista: '2027-01-07',
            itensCount: 1,
            itensResumo: [],
            introducao: '',
            clausulas: [],
            anexos: [],
            conteudoAtualOverride: null,
            historico: [],
            criadoEm: '2027-01-01T10:00:00.000Z',
            atualizadoEm: '2027-01-01T10:00:00.000Z',
            demonstracao: false,
          },
        ],
      })
    );

    const { setHeadlessTestModeForTests } = await import('../src/modules/acesso/permissions');
    setHeadlessTestModeForTests(true);
    resetHeadlessMode = () => setHeadlessTestModeForTests(false);
    const { useRentalsStore } = await import('../src/modules/locacao/rentalsStore');
    const { useQuotesStore } = await import('../src/modules/orcamentos/quotesStore');
    const { useContractsStore } = await import('../src/modules/contratos/contractsStore');
    const { usePdvStore } = await import('../src/modules/pdv/pdvStore');
    const { useAdvancedRentalsStore } = await import('../src/modules/locacao/advanced/advancedStore');
    const { useStockStore } = await import('../src/modules/estoque/stockStore');

    const createdQuote = useQuotesStore.getState().createQuote({
      clienteId: 'cli-1',
      clienteNome: 'Novo Após Remoção',
      clienteTelefone: '(11) 99999-0000',
      eventoTipo: 'Casamento',
      convidados: 50,
      localEvento: 'Salão',
      dataRetirada: '2027-02-01',
      dataEvento: '2027-02-02',
      dataDevolucaoPrevista: '2027-02-04',
      validadeAte: '2027-01-15',
      atendente: 'Ana',
      itens: [],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: '',
    });
    expect(createdQuote.numero).toBe('ORC-2027-0006');

    const saleRes = usePdvStore.getState().completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Cliente Novo',
      itens: [
        {
          productId: 'prd-cad-001',
          codigo: 'CAD-001',
          nome: 'Cadeira Tiffany Branca',
          quantidade: 1,
          valorUnitarioCents: 1400,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 1400 }],
    });
    expect(saleRes.sale?.numero).toBe('PDV-2027-0003');

    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const adt = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'ajustar_valor',
        descricao: 'Novo aditivo',
        manualDiffCents: 0,
      },
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );
    expect(adt?.numero).toBe('ADT-2027-0003');

    const os = useStockStore.getState().sendToMaintenance(
      {
        productId: 'prd-cad-001',
        produtoNome: 'Cadeira Tiffany Branca',
        quantidade: 1,
        tipo: 'higienizacao',
        responsavel: 'Lavanderia',
        prazo: '2027-01-05',
        custoCents: 1000,
        observacao: '',
      },
      'Erasmo'
    );
    expect(os.codigo).toBe('OS-2027-016');

    const ctr = useContractsStore
      .getState()
      .generateFromRental(rental, 'entrega_montagem', DEFAULT_COMPANY_INFO, undefined, DEFAULT_RENTAL_RULES, 'Erasmo');
    expect(ctr.numero).toBe('CTR-2027-0005');
  });

  it('gera próximo LOC e ORC a partir do maior código existente no mesmo ano após remoção em 2026 e em 2027', async () => {
    vi.setSystemTime(new Date(2026, 11, 21, 14, 0, 0));

    localStorage.setItem(
      'locadecora_orcamentos_v1',
      JSON.stringify([
        {
          id: 'orc-a',
          numero: 'ORC-2026-0041',
          versao: 1,
          clienteId: 'cli-1',
          clienteNome: 'Cliente A',
          clienteTelefone: '',
          eventoTipo: 'Festa',
          convidados: 10,
          localEvento: 'Salão',
          dataRetirada: '2026-12-26',
          dataEvento: '2026-12-27',
          dataDevolucaoPrevista: '2026-12-28',
          validadeAte: '2026-12-24',
          atendente: 'Ana',
          itens: [],
          subtotalCents: 0,
          freteCents: 0,
          descontoCents: 0,
          totalCents: 0,
          sinalPercent: 50,
          mostrarValorUnitario: true,
          opcoesProposta: [],
          status: 'rascunho',
          observacoes: '',
          criadoEm: '2026-12-20',
          atualizadoEm: '2026-12-20',
        },
        {
          id: 'orc-b',
          numero: 'ORC-2026-0045',
          versao: 1,
          clienteId: 'cli-2',
          clienteNome: 'Cliente B',
          clienteTelefone: '',
          eventoTipo: 'Festa',
          convidados: 10,
          localEvento: 'Salão',
          dataRetirada: '2026-12-26',
          dataEvento: '2026-12-27',
          dataDevolucaoPrevista: '2026-12-28',
          validadeAte: '2026-12-24',
          atendente: 'Ana',
          itens: [],
          subtotalCents: 0,
          freteCents: 0,
          descontoCents: 0,
          totalCents: 0,
          sinalPercent: 50,
          mostrarValorUnitario: true,
          opcoesProposta: [],
          status: 'rascunho',
          observacoes: '',
          criadoEm: '2026-12-20',
          atualizadoEm: '2026-12-20',
        },
      ])
    );

    const { setHeadlessTestModeForTests } = await import('../src/modules/acesso/permissions');
    setHeadlessTestModeForTests(true);
    resetHeadlessMode = () => setHeadlessTestModeForTests(false);
    const { useQuotesStore } = await import('../src/modules/orcamentos/quotesStore');
    const qNext2026 = useQuotesStore.getState().createQuote({
      clienteId: 'cli-3',
      clienteNome: 'Cliente C',
      clienteTelefone: '',
      eventoTipo: 'Festa',
      convidados: 15,
      localEvento: 'Salão',
      dataRetirada: '2026-12-28',
      dataEvento: '2026-12-29',
      dataDevolucaoPrevista: '2026-12-30',
      validadeAte: '2026-12-25',
      atendente: 'Ana',
      itens: [],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: '',
    });
    expect(qNext2026.numero).toBe('ORC-2026-0046');

    const { useRentalsStore } = await import('../src/modules/locacao/rentalsStore');
    vi.setSystemTime(new Date(2027, 0, 2, 12, 0, 0));
    const baseRental = useRentalsStore.getState().rentals[0];
    const r1 = useRentalsStore.getState().duplicateRental(baseRental.id, 'Erasmo');
    expect(r1?.numero).toBe('LOC-2027-0001');
  });
});
