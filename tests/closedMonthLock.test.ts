import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { DEFAULT_RENTAL_RULES, DEFAULT_ROLES } from '../src/modules/acesso/defaults';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import type { RoleId, TeamUser } from '../src/modules/acesso/types';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { usePurchaseStore } from '../src/modules/compras/purchaseStore';
import {
  ClosedMonthError,
  extractMonthPrefix,
  useAccountantStore,
} from '../src/modules/financeiro/accountantStore';
import { buildAllReceivables, useFinanceStore } from '../src/modules/financeiro/financeStore';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import type { RentalContract } from '../src/modules/locacao/types';
import { usePdvStore } from '../src/modules/pdv/pdvStore';
import { todayLocal } from '../src/shared/utils/dates';

function setActiveUser(roleId: RoleId) {
  const user: TeamUser = {
    id: `user-${roleId}`,
    nome: `Usuário ${roleId}`,
    email: `${roleId}@zinc.local`,
    telefone: '(11) 99999-0000',
    cargo: roleId,
    papelId: roleId,
    ativo: true,
    comissaoPercent: 0,
    pinPdv: '1234',
    senhaHash: 'hash-test',
    demonstracao: false,
  };
  useAccessStore.setState({
    roles: DEFAULT_ROLES.map((r) => ({
      ...r,
      modules: { ...r.modules },
      sensitive: { ...r.sensitive },
    })),
    users: [user],
    currentUserId: user.id,
    isAuthenticated: true,
    rentalRules: { ...DEFAULT_RENTAL_RULES },
  });
}

function resetHeadlessAccess() {
  setHeadlessTestModeForTests(true);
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
}

function closeTestMonth(monthPrefix: string) {
  const res = useAccountantStore.getState().closeMonth({
    monthPrefix,
    actorName: 'Contador Teste',
    receitaBrutaCents: 100000,
    despesasTotaisCents: 40000,
    resultadoLiquidoCents: 60000,
  });
  expect(res.ok).toBe(true);
}

describe('Trava de Mês Fechado entre Módulos (Tarefa 31)', () => {
  beforeEach(() => {
    resetHeadlessAccess();
    useAccountantStore.getState().resetDemoAccountant();
    useCatalogStore.getState().resetDemoCatalog();
    useRentalsStore.getState().resetDemoRentals();
    usePdvStore.getState().resetDemoPdv();
    useFinanceStore.getState().resetDemoFinance();
    useAdvancedRentalsStore.getState().resetDemoAdvanced();
    usePurchaseStore.setState({ orders: [], nextSeq: 1 });
  });

  afterEach(() => {
    resetHeadlessAccess();
    setHeadlessTestModeForTests(false);
  });

  it('extrai prefixo YYYY-MM de formatos ISO, BR e timestamps e valida mês fechado', () => {
    expect(extractMonthPrefix('2026-11-18')).toBe('2026-11');
    expect(extractMonthPrefix('2026-11')).toBe('2026-11');
    expect(extractMonthPrefix('2026-11-18T14:22:00.000Z')).toBe('2026-11');
    expect(extractMonthPrefix('18/11/2026')).toBe('2026-11');
    expect(extractMonthPrefix('18/11/2026 14:22')).toBe('2026-11');
    expect(extractMonthPrefix('')).toBeNull();
  });

  it('bloqueia criação, baixa, estorno, caução, conciliação e comissão em mês fechado no financeStore', () => {
    const fin = useFinanceStore.getState();

    // Cria lançamentos enquanto 2026-11 está aberto (para depois tentar alterar/baixar/estornar/conciliar)
    fin.createManualReceivables({
      clienteNome: 'Cliente Novembro',
      descricao: 'Serviço teste novembro',
      valorTotalCents: 50000,
      parcelas: 1,
      primeiroVencimento: '2026-11-15',
      jurosPercentMes: 0,
      multaPercent: 0,
      contaId: 'acc-banco',
      actorName: 'Admin',
    });
    const recNov = useFinanceStore
      .getState()
      .manualReceivables.find((r) => r.clienteNome === 'Cliente Novembro')!;
    expect(recNov).toBeTruthy();

    const payNov = fin.createPayable({
      descricao: 'Fornecedor Novembro',
      categoria: 'Manutenção',
      centroCusto: 'Estoque',
      vencimento: '2026-11-12',
      valorCents: 18000,
      recorrencia: 'unica',
      contaId: 'acc-banco',
      actorName: 'Admin',
    });

    const payRecurrentOct = fin.createPayable({
      descricao: 'Internet Outubro Mensal',
      categoria: 'Outros',
      centroCusto: 'Administrativo',
      vencimento: '2026-10-20',
      valorCents: 12000,
      recorrencia: 'mensal',
      contaId: 'acc-banco',
      actorName: 'Admin',
    });

    fin.registerDepositAction({
      action: 'receber',
      rentalNumero: 'LOC-2026-TEST',
      clienteNome: 'Cliente Caução Nov',
      valorCents: 30000,
      data: '2026-11-05',
      contaId: 'acc-banco',
      actorName: 'Admin',
    });
    const depNov = useFinanceStore
      .getState()
      .deposits.find((d) => d.rentalNumero === 'LOC-2026-TEST')!;

    fin.importStatementText('2026-11-15;PIX TESTE NOV;500,00');
    const stmtNov = useFinanceStore.getState().statementLines[0];

    // Fecha o mês de teste 2026-11
    closeTestMonth('2026-11');

    // 1) Criar recebível em 2026-11 (ou com parcela que cai em 2026-11)
    expect(() =>
      fin.createManualReceivables({
        clienteNome: 'Bloqueado',
        descricao: 'Parcela fechada',
        valorTotalCents: 20000,
        parcelas: 2,
        primeiroVencimento: '2026-10-10', // 2ª parcela cai em 2026-11-10
        jurosPercentMes: 0,
        multaPercent: 0,
        contaId: 'acc-banco',
        actorName: 'Admin',
      })
    ).toThrowError(ClosedMonthError);

    // 2) Baixar recebível de 2026-11 (mesmo tentando pagar em mês aberto) ou pagar em 2026-11
    const computedNov = buildAllReceivables({
      rentals: [],
      addendums: [],
      sales: [],
      manualReceivables: useFinanceStore.getState().manualReceivables,
      linkedOverrides: useFinanceStore.getState().linkedOverrides,
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-20',
    }).find((r) => r.id === recNov.id)!;

    expect(() =>
      fin.receiveReceivable({
        receivable: computedNov,
        valorCents: 50000,
        metodo: 'pix',
        contaId: 'acc-banco',
        dataPagamento: '2026-12-01',
        actorName: 'Admin',
      })
    ).toThrow(/11\/2026 está fechada/);

    // 3) Estornar lançamento de 2026-11
    expect(() => fin.refundReceivable(recNov.id, 'Teste estorno', 'Admin')).toThrowError(
      ClosedMonthError
    );

    // 4) Caução em 2026-11 (receber nova, devolver ou reter a existente de 2026-11)
    expect(() =>
      fin.registerDepositAction({
        action: 'receber',
        rentalNumero: 'LOC-BLOQ',
        clienteNome: 'Cliente',
        valorCents: 10000,
        data: '2026-11-22',
        contaId: 'acc-banco',
        actorName: 'Admin',
      })
    ).toThrowError(ClosedMonthError);

    expect(() =>
      fin.registerDepositAction({
        action: 'devolver',
        depositId: depNov.id,
        valorCents: depNov.valorCents,
        data: '2026-12-02',
        contaId: 'acc-banco',
        actorName: 'Admin',
      })
    ).toThrowError(ClosedMonthError);

    expect(() =>
      fin.registerDepositAction({
        action: 'reter_parcial',
        depositId: depNov.id,
        valorCents: 10000,
        motivo: 'Quebra',
        data: '2026-12-02',
        contaId: 'acc-banco',
        actorName: 'Admin',
      })
    ).toThrowError(ClosedMonthError);

    // 5) Criar, pagar e estornar conta a pagar em 2026-11
    expect(() =>
      fin.createPayable({
        descricao: 'Despesa bloqueada',
        categoria: 'Outros',
        centroCusto: 'Administrativo',
        vencimento: '2026-11-25',
        valorCents: 9900,
        recorrencia: 'unica',
        contaId: 'acc-banco',
        actorName: 'Admin',
      })
    ).toThrowError(ClosedMonthError);

    expect(() =>
      fin.payPayable({
        payableId: payNov.id,
        valorCents: 18000,
        metodo: 'pix',
        contaId: 'acc-banco',
        dataPagamento: '2026-12-02',
        actorName: 'Admin',
      })
    ).toThrowError(ClosedMonthError);

    // Pagar recorrente de outubro cuja próxima parcela cairia em 2026-11
    expect(() =>
      fin.payPayable({
        payableId: payRecurrentOct.id,
        valorCents: 12000,
        metodo: 'pix',
        contaId: 'acc-banco',
        dataPagamento: '2026-10-20',
        actorName: 'Admin',
      })
    ).toThrow(/11\/2026/);

    expect(() => fin.refundPayable(payNov.id, 'Estorno bloqueado', 'Admin')).toThrowError(
      ClosedMonthError
    );

    // 6) Conciliação bancária e comissão em 2026-11
    expect(() => fin.toggleReconcile('pagar', payNov.id, 'Admin')).toThrowError(
      ClosedMonthError
    );
    expect(() => fin.markStatementReconciled(stmtNov.id, 'EXT-1')).toThrowError(
      ClosedMonthError
    );
    expect(() =>
      fin.payCommission(
        {
          id: 'com-nov-1',
          userId: 'u1',
          userNome: 'Vendedora',
          periodoMes: '2026-11',
          baseVendasCents: 100000,
          percentual: 5,
          comissaoCents: 5000,
          status: 'pendente',
        },
        'acc-banco',
        'Admin'
      )
    ).toThrowError(ClosedMonthError);

    // Garante que outro mês aberto (2026-12) continua funcionando normalmente
    const createdDec = fin.createPayable({
      descricao: 'Despesa Dezembro Aberto',
      categoria: 'Outros',
      centroCusto: 'Administrativo',
      vencimento: '2026-12-10',
      valorCents: 5000,
      recorrencia: 'unica',
      contaId: 'acc-banco',
      actorName: 'Admin',
    });
    expect(createdDec.vencimento).toBe('2026-12-10');
  });

  it('bloqueia criação, pagamento, avaria em devolução, aditivo e cancelamento em mês fechado na Locação', () => {
    const rentalOpen = useRentalsStore.getState().rentals[0];
    expect(rentalOpen).toBeTruthy();

    closeTestMonth('2026-11');

    // Criar locação com vencimento do saldo em 2026-11
    expect(() =>
      useRentalsStore.getState().createRental(
        {
          clienteId: rentalOpen.clienteId,
          clienteNome: rentalOpen.clienteNome,
          clienteTelefone: rentalOpen.clienteTelefone,
          clienteDeRisco: false,
          autorizadosResumo: 'Titular',
          eventoTipo: 'Casamento',
          convidados: 50,
          dataRetirada: '2026-11-10',
          horaRetirada: '09:00',
          dataEvento: '2026-11-11',
          horaEvento: '18:00',
          dataDevolucaoPrevista: '2026-11-12',
          horaDevolucao: '14:00',
          janelaEntrega: '09:00 às 12:00',
          localEvento: 'Salão Teste',
          enderecoEntrega: 'Rua Teste, 10',
          equipeResponsavel: 'Equipe A',
          itens: [],
          subtotalCents: 50000,
          descontoCents: 0,
          freteCents: 0,
          montagemCents: 0,
          taxaUrgenciaCents: 0,
          caucaoCents: 0,
          cobrancaDanosCents: 0,
          totalCents: 50000,
          sinalPercent: 30,
          sinalSugeridoCents: 15000,
          valorPagoCents: 0,
          saldoCents: 50000,
          vencimentoSaldo: '2026-11-10',
          status: 'aguardando_sinal',
          statusPagamento: 'pendente',
          contratoAssinado: false,
          pagamentos: [],
        },
        'Admin',
        { todayIso: '2026-12-01' }
      )
    ).toThrowError(ClosedMonthError);

    // Registrar pagamento com data em 2026-11
    expect(() =>
      useRentalsStore.getState().recordPayment(
        rentalOpen.id,
        [
          {
            data: '2026-11-18',
            objetivo: 'saldo',
            metodo: 'pix',
            valorCents: 5000,
            liquidoCents: 5000,
          },
        ],
        'Admin'
      )
    ).toThrowError(ClosedMonthError);

    // Injetar locação de novembro no estado para testar aditivo, devolução com avaria e cancelamento
    const rentalNov: RentalContract = {
      ...rentalOpen,
      id: 'loc-nov-test',
      numero: 'LOC-2026-9999',
      status: 'na_rua',
      dataRetirada: '2026-11-10',
      dataEvento: '2026-11-11',
      dataDevolucaoPrevista: '2026-11-12',
      vencimentoSaldo: '2026-11-10',
      criadoEm: '2026-11-05T10:00:00.000Z',
      pagamentos: [
        {
          id: 'pg-nov-1',
          data: '2026-11-05',
          objetivo: 'sinal',
          metodo: 'pix',
          valorCents: 10000,
          liquidoCents: 10000,
        },
      ],
    };
    const rentalNovConfirmada: RentalContract = {
      ...rentalNov,
      id: 'loc-nov-confirmada',
      numero: 'LOC-2026-9998',
      status: 'confirmada',
    };
    useRentalsStore.setState((s) => ({
      rentals: [rentalNov, rentalNovConfirmada, ...s.rentals],
    }));

    // Termo aditivo com impacto financeiro em locação de mês fechado
    const addendum = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rentalNov.id,
        tipo: 'ajustar_valor',
        descricao: 'Ajuste indevido em mês fechado',
        manualDiffCents: 5000,
      },
      DEFAULT_RENTAL_RULES,
      'Admin'
    );
    expect(addendum).toBeNull();
    expect(useAdvancedRentalsStore.getState().lastAddendumError).toContain('11/2026 está fechada');

    // Cancelar locação confirmada com pagamentos em mês fechado
    const cancelRes = useRentalsStore
      .getState()
      .cancelRental(rentalNovConfirmada.id, 'Cancelamento teste', 'Admin');
    expect(cancelRes.ok).toBe(false);
    expect(cancelRes.error).toContain('11/2026 está fechada');

    // Devolução com avaria cobrada em mês fechado
    const firstItem = rentalNov.itens[0];
    expect(firstItem).toBeTruthy();
    const returnRes = useRentalsStore.getState().performReturn(
      rentalNov.id,
      [
        {
          lineId: firstItem.id,
          okQty: Math.max(0, firstItem.quantidade - 1),
          brokenQty: 1,
          lostQty: 0,
        },
      ],
      'Conferência de devolução em mês fechado',
      'Admin'
    );
    expect(returnRes.ok).toBe(false);
    expect(returnRes.error).toContain('11/2026 está fechada');
  });

  it('bloqueia vendas, movimentações e estornos em mês fechado no PDV e compras em mês fechado sem sujar estoque', () => {
    const currentMonth = todayLocal().slice(0, 7);
    const catalogBefore = useCatalogStore.getState().items;
    const sellable = catalogBefore.find(
      (i) => (i.tipo === 'venda' || i.tipo === 'ambos') && i.estoqueTotal > 2
    )!;
    expect(sellable).toBeTruthy();

    // Cria pedido de compra com previsão de pagamento em 2026-11
    const order = usePurchaseStore.getState().createOrder({
      supplierNome: 'Fornecedor Fechado',
      previsaoEntrega: '2026-11-20',
      freteCents: 0,
      descontoCents: 0,
      itens: [
        {
          productId: sellable.id,
          codigo: sellable.codigo,
          nome: sellable.nome,
          quantidade: 4,
          custoUnitarioCents: 1000,
        },
      ],
    });

    closeTestMonth('2026-11');

    // Receber compra que lançaria conta a pagar em 2026-11 deve falhar e preservar o estoque
    const stockBeforePurchase = useCatalogStore
      .getState()
      .items.find((i) => i.id === sellable.id)!.estoqueTotal;

    expect(() =>
      usePurchaseStore.getState().receiveOrder({
        orderId: order.id,
        createPayable: true,
        actorName: 'Admin',
      })
    ).toThrowError(ClosedMonthError);

    const stockAfterBlockedPurchase = useCatalogStore
      .getState()
      .items.find((i) => i.id === sellable.id)!.estoqueTotal;
    expect(stockAfterBlockedPurchase).toBe(stockBeforePurchase);

    // Garante venda antiga em 2026-11 e testa estorno bloqueado mesmo com mês atual aberto
    usePdvStore.setState((s) => ({
      sales: [
        {
          id: 'pdv-nov-1',
          numero: 'PDV-2026-9999',
          dataHora: '15/11/2026 10:00',
          criadoEmIso: '2026-11-15T10:00:00.000Z',
          operador: 'Admin',
          vendedor: 'Admin',
          clienteNome: 'Cliente Nov',
          itens: [],
          subtotalCents: 5000,
          descontoGeralCents: 0,
          totalCents: 5000,
          pagamentos: [{ metodo: 'pix', valorCents: 5000 }],
          trocoCents: 0,
          status: 'concluida',
        },
        ...s.sales,
      ],
    }));

    const refundNovRes = usePdvStore
      .getState()
      .refundSale('pdv-nov-1', 'Estorno indevido', 'Admin');
    expect(refundNovRes.ok).toBe(false);
    expect(refundNovRes.error).toContain('11/2026 está fechada');

    // Fecha o mês atual e verifica bloqueio de venda, movimentação de caixa e baixa de saldo de locação no PDV
    usePdvStore.getState().openRegister(10000, 'Admin');
    closeTestMonth(currentMonth);

    expect(() =>
      usePdvStore.getState().addCashMovement('sangria', 2000, 'Retirada', 'Admin')
    ).toThrowError(ClosedMonthError);

    const unitPrice = sellable.precoVendaCents || sellable.valorLocacaoCents || 2500;
    const saleBlocked = usePdvStore.getState().completeSale({
      operador: 'Admin',
      vendedor: 'Admin',
      clienteNome: 'Cliente Balcão',
      itens: [
        {
          productId: sellable.id,
          codigo: sellable.codigo,
          nome: sellable.nome,
          quantidade: 1,
          valorUnitarioCents: unitPrice,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'pix', valorCents: unitPrice }],
    });
    expect(saleBlocked.ok).toBe(false);
    expect(saleBlocked.error).toContain('fechada');

    const rentalWithBalance = useRentalsStore.getState().rentals.find((r) => r.saldoCents > 0)!;
    const receiveBalanceBlocked = usePdvStore
      .getState()
      .receiveRentalBalance(rentalWithBalance.id, 'pix', 'Admin');
    expect(receiveBalanceBlocked.ok).toBe(false);
    expect(receiveBalanceBlocked.error).toContain('fechada');
  });

  it('exige permissão para fechar/reabrir mês e justificativa na reabertura, liberando edições após reabrir', () => {
    // 1. Perfil sem edição financeira (atendimento / gerente) não pode fechar nem reabrir
    setActiveUser('atendimento');
    const denyClose = useAccountantStore.getState().closeMonth({
      monthPrefix: '2026-11',
      actorName: 'Atendente',
      receitaBrutaCents: 50000,
      despesasTotaisCents: 10000,
      resultadoLiquidoCents: 40000,
    });
    expect(denyClose.ok).toBe(false);
    expect(useAccountantStore.getState().isMonthClosed('2026-11')).toBe(false);

    // 2. Financeiro/Admin fecha normalmente
    setActiveUser('financeiro');
    closeTestMonth('2026-11');
    expect(useAccountantStore.getState().isMonthClosed('2026-11')).toBe(true);

    // Lançamento em 2026-11 está bloqueado
    expect(() =>
      useFinanceStore.getState().createPayable({
        descricao: 'Bloqueado enquanto fechado',
        categoria: 'Outros',
        centroCusto: 'Administrativo',
        vencimento: '2026-11-28',
        valorCents: 5000,
        recorrencia: 'unica',
        contaId: 'acc-banco',
        actorName: 'Financeiro',
      })
    ).toThrowError(ClosedMonthError);

    // 3. Gerente (somente visualização financeira, sem 'editar') não pode reabrir mesmo com justificativa longa
    setActiveUser('gerente');
    const denyReopenByRole = useAccountantStore.getState().reopenMonth({
      monthPrefix: '2026-11',
      actorName: 'Gerente',
      justification: 'Tentativa de reabertura sem permissão financeira de edição',
    });
    expect(denyReopenByRole.ok).toBe(false);
    expect(useAccountantStore.getState().isMonthClosed('2026-11')).toBe(true);

    // 4. Financeiro não pode reabrir sem justificativa suficiente
    setActiveUser('financeiro');
    const denyShortReason = useAccountantStore.getState().reopenMonth({
      monthPrefix: '2026-11',
      actorName: 'Financeiro',
      justification: 'abc',
    });
    expect(denyShortReason.ok).toBe(false);
    expect(useAccountantStore.getState().isMonthClosed('2026-11')).toBe(true);

    // 5. Financeiro com justificativa válida reabre e desbloqueia lançamentos
    const allowReopen = useAccountantStore.getState().reopenMonth({
      monthPrefix: '2026-11',
      actorName: 'Financeiro',
      justification: 'Lançamento complementar de nota fiscal recebida do fornecedor',
    });
    expect(allowReopen.ok).toBe(true);
    expect(useAccountantStore.getState().isMonthClosed('2026-11')).toBe(false);

    const unlockedPayable = useFinanceStore.getState().createPayable({
      descricao: 'Liberado após reabertura',
      categoria: 'Outros',
      centroCusto: 'Administrativo',
      vencimento: '2026-11-28',
      valorCents: 5000,
      recorrencia: 'unica',
      contaId: 'acc-banco',
      actorName: 'Financeiro',
    });
    expect(unlockedPayable.vencimento).toBe('2026-11-28');
  });
});
