import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { DEFAULT_RENTAL_RULES, DEFAULT_ROLES } from '../src/modules/acesso/defaults';
import {
  computeSuggestedReturnDate,
  hasSensitivePermission,
  setHeadlessTestModeForTests,
  validateDiscount,
} from '../src/modules/acesso/permissions';
import type { RoleId, TeamUser } from '../src/modules/acesso/types';
import { AdministrationView } from '../src/modules/acesso/AdministrationView';
import { CatalogView } from '../src/modules/catalogo/CatalogView';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { usePurchaseStore } from '../src/modules/compras/purchaseStore';
import { StockOverviewTab } from '../src/modules/estoque/StockTabsPrimary';
import { useStockStore } from '../src/modules/estoque/stockStore';
import { FinanceView } from '../src/modules/financeiro/FinanceView';
import { useFinanceStore } from '../src/modules/financeiro/financeStore';
import type { ComputedReceivable } from '../src/modules/financeiro/types';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { QuotesView } from '../src/modules/orcamentos/QuotesView';
import { useQuotesStore } from '../src/modules/orcamentos/quotesStore';
import { usePdvStore } from '../src/modules/pdv/pdvStore';
import { PricingSimulatorView } from '../src/modules/precificacao/PricingSimulatorView';
import { ReportsView } from '../src/modules/relatorios/ReportsView';

function setActiveUser(roleId: RoleId, overrides?: Partial<TeamUser>) {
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
    ...overrides,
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
  return user;
}

function resetHeadless() {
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

describe('Engineering audit — Permissões sensíveis, regressões e integridade', () => {
  beforeEach(() => {
    resetHeadless();
    useCatalogStore.getState().resetDemoCatalog();
    useStockStore.getState().resetDemoStock();
    useRentalsStore.getState().resetDemoRentals();
    useQuotesStore.getState().resetDemoQuotes();
    usePdvStore.getState().resetDemoPdv();
    useFinanceStore.getState().resetDemoFinance();
    usePurchaseStore.setState({ orders: [], nextSeq: 1 });
    useAdvancedRentalsStore.getState().resetDemoAdvanced();
  });

  afterEach(() => {
    resetHeadless();
    setHeadlessTestModeForTests(false);
  });

  it('opera em modo fail-closed quando há usuários mas nenhum está autenticado', () => {
    setActiveUser('admin');
    useAccessStore.setState({ isAuthenticated: false });
    expect(hasSensitivePermission('verFinanceiro')).toBe(false);
    expect(hasSensitivePermission('ajustarEstoque')).toBe(false);
    expect(validateDiscount(100, 1000).ok).toBe(false);

    // FinanceView, ReportsView e PricingSimulatorView não devem cair em fallback para users[0]
    const finHtml = renderToStaticMarkup(
      React.createElement(FinanceView, { actorName: 'Teste', onNotify: () => {} })
    );
    expect(finHtml).toContain('Acesso financeiro restrito');

    const repHtml = renderToStaticMarkup(
      React.createElement(ReportsView, { actorName: 'Teste', onNotify: () => {} })
    );
    expect(repHtml).toContain('Relatórios restritos ao perfil atual');

    const priceHtml = renderToStaticMarkup(
      React.createElement(PricingSimulatorView, { onNotify: () => {} })
    );
    expect(priceHtml).toContain('Acesso restrito a custos e lucro');
  });

  it('calcula devolução sugerida corretamente nos 3 modos (incluindo dia_seguinte)', () => {
    expect(
      computeSuggestedReturnDate('2027-05-01', '2027-05-02', {
        devolucaoModo: 'evento_mais_dias',
        devolucaoDiasPadrao: 2,
      })
    ).toBe('2027-05-04');

    expect(
      computeSuggestedReturnDate('2027-05-01', '2027-05-02', {
        devolucaoModo: 'dia_seguinte',
        devolucaoDiasPadrao: 5,
      })
    ).toBe('2027-05-03');

    expect(
      computeSuggestedReturnDate('2027-05-01', '2027-05-02', {
        devolucaoModo: 'retirada_mais_dias',
        devolucaoDiasPadrao: 3,
      })
    ).toBe('2027-05-04');
  });

  it('QuotesView renderiza sem erro para perfil restrito', () => {
    setActiveUser('atendimento');
    const html = renderToStaticMarkup(
      React.createElement(QuotesView, {
        actorName: 'Atendente',
        onNotify: () => {},
      })
    );
    expect(html).toContain('Orçamentos');
  });

  it('bloqueia desconto acima do limite do papel em locações, orçamentos e PDV', () => {
    setActiveUser('atendimento'); // maxDescontoPercent = 5%
    const prod = useCatalogStore.getState().items.find((i) => i.tipo !== 'servico')!;

    expect(() =>
      useRentalsStore.getState().createRental(
        {
          clienteId: 'cli-1',
          clienteNome: 'Cliente Teste',
          clienteTelefone: '(11) 99999-1111',
          clienteDeRisco: false,
          autorizadosResumo: '',
          eventoTipo: 'Festa',
          convidados: 20,
          dataRetirada: '2027-08-01',
          horaRetirada: '09:00',
          dataEvento: '2027-08-02',
          horaEvento: '18:00',
          dataDevolucaoPrevista: '2027-08-04',
          horaDevolucao: '14:00',
          janelaEntrega: '09:00 às 12:00',
          localEvento: 'Salão',
          enderecoEntrega: 'Rua A',
          equipeResponsavel: 'Equipe',
          itens: [
            {
              id: 'li-1',
              productId: prod.id,
              codigo: prod.codigo,
              nome: prod.nome,
              tipo: 'produto',
              quantidade: 1,
              valorUnitarioCents: 10000,
              valorReposicaoCents: 20000,
              checkedOutQty: 0,
              returnedOkQty: 0,
              returnedBrokenQty: 0,
              returnedLostQty: 0,
            },
          ],
          subtotalCents: 10000,
          descontoCents: 1000, // 10% > 5%
          freteCents: 0,
          montagemCents: 0,
          taxaUrgenciaCents: 0,
          caucaoCents: 0,
          cobrancaDanosCents: 0,
          totalCents: 9000,
          sinalPercent: 50,
          sinalSugeridoCents: 4500,
          valorPagoCents: 0,
          saldoCents: 9000,
          vencimentoSaldo: '2027-08-01',
          status: 'rascunho',
          statusPagamento: 'pendente',
          contratoAssinado: false,
          pagamentos: [],
        },
        'Atendente'
      )
    ).toThrow(/excede o limite máximo/);

    expect(() =>
      useQuotesStore.getState().createQuote({
        clienteId: 'cli-1',
        clienteNome: 'Cliente Teste',
        clienteTelefone: '(11) 99999-1111',
        eventoTipo: 'Festa',
        convidados: 20,
        localEvento: 'Salão',
        dataRetirada: '2027-08-01',
        dataEvento: '2027-08-02',
        dataDevolucaoPrevista: '2027-08-04',
        validadeAte: '2027-07-20',
        atendente: 'Atendente',
        itens: [
          {
            id: 'qi-1',
            productId: prod.id,
            codigo: prod.codigo,
            nome: prod.nome,
            tipo: 'produto',
            quantidade: 1,
            valorUnitarioCents: 10000,
            valorReposicaoCents: 20000,
          },
        ],
        freteCents: 0,
        descontoCents: 1500, // 15% > 5%
        sinalPercent: 50,
        mostrarValorUnitario: true,
        observacoes: '',
      })
    ).toThrow(/excede o limite máximo/);

    usePdvStore.getState().openRegister(0, 'Atendente');
    const saleRes = usePdvStore.getState().completeSale({
      operador: 'Atendente',
      vendedor: 'Atendente',
      clienteNome: 'Balcão',
      itens: [
        {
          productId: prod.id,
          codigo: prod.codigo,
          nome: prod.nome,
          quantidade: 1,
          valorUnitarioCents: 10000,
          descontoCents: 0,
        },
      ],
      descontoGeralCents: 2000, // 20% > 5%
      pagamentos: [{ metodo: 'pix', valorCents: 8000 }],
    });
    expect(saleRes.ok).toBe(false);
    expect(saleRes.error).toMatch(/excede o limite máximo/);
  });

  it('enforce alterarDevolucaoSugerida inclusive no modo dia_seguinte', () => {
    setActiveUser('atendimento'); // alterarDevolucaoSugerida = false
    useAccessStore.setState({
      rentalRules: { ...DEFAULT_RENTAL_RULES, devolucaoModo: 'dia_seguinte', devolucaoDiasPadrao: 4 },
    });
    const prod = useCatalogStore.getState().items.find((i) => i.tipo !== 'servico')!;

    // Data errada (+2 dias em vez de +1 dia) deve falhar
    expect(() =>
      useQuotesStore.getState().createQuote({
        clienteId: 'cli-1',
        clienteNome: 'Cliente',
        clienteTelefone: '',
        eventoTipo: 'Festa',
        convidados: 10,
        localEvento: 'Salão',
        dataRetirada: '2027-09-01',
        dataEvento: '2027-09-02',
        dataDevolucaoPrevista: '2027-09-04',
        validadeAte: '2027-08-20',
        atendente: 'Atendente',
        itens: [
          {
            id: 'qi-2',
            productId: prod.id,
            codigo: prod.codigo,
            nome: prod.nome,
            tipo: 'produto',
            quantidade: 1,
            valorUnitarioCents: 5000,
            valorReposicaoCents: 10000,
          },
        ],
        freteCents: 0,
        descontoCents: 0,
        sinalPercent: 50,
        mostrarValorUnitario: true,
        observacoes: '',
      })
    ).toThrow(/data de devolução sugerida/);

    // Data correta (dia seguinte: 2027-09-03) deve funcionar
    const created = useQuotesStore.getState().createQuote({
      clienteId: 'cli-1',
      clienteNome: 'Cliente',
      clienteTelefone: '',
      eventoTipo: 'Festa',
      convidados: 10,
      localEvento: 'Salão',
      dataRetirada: '2027-09-01',
      dataEvento: '2027-09-02',
      dataDevolucaoPrevista: '2027-09-03',
      validadeAte: '2027-08-20',
      atendente: 'Atendente',
      itens: [
        {
          id: 'qi-3',
          productId: prod.id,
          codigo: prod.codigo,
          nome: prod.nome,
          tipo: 'produto',
          quantidade: 1,
          valorUnitarioCents: 5000,
          valorReposicaoCents: 10000,
        },
      ],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: '',
    });
    expect(created.dataDevolucaoPrevista).toBe('2027-09-03');
  });

  it('performReturn com waiveDamages negado NÃO cria manutenção nem desconta estoque', () => {
    setActiveUser('admin');
    const prod = useCatalogStore.getState().items.find((i) => i.tipo !== 'servico' && i.estoqueTotal >= 5)!;
    const stockBefore = prod.estoqueTotal;
    const maintBefore = useStockStore.getState().maintenanceOrders.length;

    const rental = useRentalsStore.getState().createRental(
      {
        clienteId: 'cli-1',
        clienteNome: 'Cliente Teste',
        clienteTelefone: '',
        clienteDeRisco: false,
        autorizadosResumo: '',
        eventoTipo: 'Casamento',
        convidados: 50,
        dataRetirada: '2027-10-01',
        horaRetirada: '09:00',
        dataEvento: '2027-10-02',
        horaEvento: '18:00',
        dataDevolucaoPrevista: '2027-10-04',
        horaDevolucao: '14:00',
        janelaEntrega: '09:00 às 12:00',
        localEvento: 'Salão',
        enderecoEntrega: '',
        equipeResponsavel: 'Equipe',
        itens: [
          {
            id: 'line-atom',
            productId: prod.id,
            codigo: prod.codigo,
            nome: prod.nome,
            tipo: 'produto',
            quantidade: 4,
            valorUnitarioCents: 1000,
            valorReposicaoCents: 5000,
            checkedOutQty: 4,
            returnedOkQty: 0,
            returnedBrokenQty: 0,
            returnedLostQty: 0,
          },
        ],
        subtotalCents: 4000,
        descontoCents: 0,
        freteCents: 0,
        montagemCents: 0,
        taxaUrgenciaCents: 0,
        caucaoCents: 0,
        cobrancaDanosCents: 0,
        totalCents: 4000,
        sinalPercent: 50,
        sinalSugeridoCents: 2000,
        valorPagoCents: 4000,
        saldoCents: 0,
        vencimentoSaldo: '2027-10-01',
        status: 'na_rua',
        statusPagamento: 'pago',
        contratoAssinado: true,
        pagamentos: [],
      },
      'Admin'
    );

    // Muda para atendimento (perdoarAtrasoOuDano = false) e tenta devolver com quebra + perda + perdão
    setActiveUser('atendimento');
    const denied = useRentalsStore.getState().performReturn(
      rental.id,
      [{ lineId: 'line-atom', okQty: 2, brokenQty: 1, lostQty: 1 }],
      'Tentativa sem permissão',
      'Atendente',
      { waiveDamages: true }
    );

    expect(denied.ok).toBe(false);
    expect(denied.error).toMatch(/perdoar/i);

    // Integridade garantida: nenhum efeito colateral parcial em estoque ou manutenção
    const prodAfter = useCatalogStore.getState().items.find((i) => i.id === prod.id)!;
    expect(prodAfter.estoqueTotal).toBe(stockBefore);
    expect(useStockStore.getState().maintenanceOrders.length).toBe(maintBefore);
  });

  it('receiveOrder de compras dá entrada no estoque mesmo para perfil sem ajuste manual', () => {
    const prod = useCatalogStore.getState().items.find((i) => i.tipo !== 'servico')!;
    const stockBefore = prod.estoqueTotal;

    setActiveUser('financeiro'); // ajustarEstoque = false
    const order = usePurchaseStore.getState().createOrder({
      supplierId: 'sup-1',
      supplierNome: 'Fornecedor X',
      previsaoEntrega: '2027-02-01',
      freteCents: 0,
      descontoCents: 0,
      observacoes: '',
      itens: [
        {
          productId: prod.id,
          codigo: prod.codigo,
          nome: prod.nome,
          quantidade: 3,
          custoUnitarioCents: 1000,
        },
      ],
    });
    const res = usePurchaseStore.getState().receiveOrder({
      orderId: order.id,
      createPayable: false,
      actorName: 'Financeiro',
    });

    expect(res.totalUnitsEntered).toBe(3);
    const stockAfter = useCatalogStore.getState().items.find((i) => i.id === prod.id)!.estoqueTotal;
    expect(stockAfter).toBe(stockBefore + 3);
  });

  it('approveInventorySession bloqueia usuário sem ajustarEstoque sem alterar o estoque', () => {
    setActiveUser('admin');
    const prod = useCatalogStore.getState().items.find((i) => i.tipo !== 'servico')!;
    const stockBefore = prod.estoqueTotal;
    const session = useStockStore.getState().startInventorySession('Auditoria', 'Geral');
    useStockStore.getState().updateInventoryCount(session.id, prod.id, stockBefore + 10);

    setActiveUser('atendimento'); // ajustarEstoque = false
    const adjusted = useStockStore.getState().approveInventorySession(session.id, 'Teste', 'Atendente');
    expect(adjusted).toBe(0);
    expect(useCatalogStore.getState().items.find((i) => i.id === prod.id)!.estoqueTotal).toBe(stockBefore);
    expect(
      useStockStore.getState().inventorySessions.find((s) => s.id === session.id)?.status
    ).toBe('em_andamento');
  });

  it('receiveReceivable bloqueia perdão de multa/juros para perfil sem perdoarAtrasoOuDano', () => {
    setActiveUser('atendimento');
    const overdue: ComputedReceivable = {
      id: 'rec-test',
      codigo: 'REC-999',
      origem: 'manual',
      manual: true,
      clienteNome: 'Cliente Atraso',
      descricao: 'Cobrança',
      parcelaAtual: 1,
      totalParcelas: 1,
      vencimento: '2026-01-01',
      valorOriginalCents: 10000,
      valorPagoCents: 0,
      jurosPercentMes: 2,
      multaPercent: 2,
      diasAtraso: 30,
      multaCents: 200,
      jurosCents: 200,
      saldoAbertoCents: 10400,
      valorAtualizadoCents: 10400,
      status: 'atrasado',
    };

    expect(() =>
      useFinanceStore.getState().receiveReceivable({
        receivable: overdue,
        valorCents: 10000,
        metodo: 'pix',
        contaId: 'acc-banco',
        dataPagamento: '2026-12-23',
        actorName: 'Atendente',
        waiveLateFees: true,
      })
    ).toThrow(/perdoar multa ou juros/);
  });

  it('bloqueia setRentalRules, updateRoleSensitive, fecharCaixa, liberarRetiradaSemSinal e aprovarAditivo para perfis não autorizados', () => {
    setActiveUser('atendimento');

    // alterarRegrasLocacao
    const prevDays = useAccessStore.getState().rentalRules.devolucaoDiasPadrao;
    useAccessStore.getState().setRentalRules({ devolucaoDiasPadrao: 99 });
    expect(useAccessStore.getState().rentalRules.devolucaoDiasPadrao).toBe(prevDays);

    // updateRoleSensitive (admin only)
    useAccessStore.getState().updateRoleSensitive('atendimento', { verFinanceiro: true });
    expect(hasSensitivePermission('verFinanceiro')).toBe(false);

    // fecharCaixa
    usePdvStore.getState().openRegister(10000, 'Atendente');
    expect(usePdvStore.getState().closeRegister(10000)).toBeNull();
    expect(usePdvStore.getState().register?.status).toBe('aberto');

    // liberarRetiradaSemSinal
    expect(() =>
      useRentalsStore.getState().performCheckout('loc-1', 'Fulano', true, 'Atendente')
    ).toThrow(/Permissão negada/);

    // aprovarAditivo
    expect(
      useAdvancedRentalsStore.getState().createAddendum(
        {
          rentalId: 'loc-1',
          tipo: 'ajustar_valor',
          descricao: 'Teste',
          manualDiffCents: 5000,
        },
        DEFAULT_RENTAL_RULES,
        'Atendente'
      )
    ).toBeNull();

    // AdministrationView renderiza modo somente leitura
    const admHtml = renderToStaticMarkup(
      React.createElement(AdministrationView, { onNotify: () => {} })
    );
    expect(admHtml).toContain('Somente leitura');
  });

  it('mascara patrimônio (custo) no Catálogo e Estoque quando verCustosELucro é falso', () => {
    setActiveUser('atendimento'); // verCustosELucro = false
    const catHtml = renderToStaticMarkup(
      React.createElement(CatalogView, { actorName: 'Atendente', onNotify: () => {} })
    );
    expect(catHtml).toContain('Acesso restrito');

    const stockHtml = renderToStaticMarkup(React.createElement(StockOverviewTab));
    expect(stockHtml).toContain('Acesso restrito');
  });

  it('valida PIN do PDV corretamente via verifyUserPin', () => {
    const user = setActiveUser('atendimento', { pinPdv: '4321' });
    expect(useAccessStore.getState().verifyUserPin(user.id, '0000')).toBe(false);
    expect(useAccessStore.getState().verifyUserPin(user.id, '4321')).toBe(true);
  });
});
