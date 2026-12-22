import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { hashPasswordWithSalt } from '../src/modules/acesso/crypto';
import { resolveEventCalculation } from '../src/modules/calculadora/calculatorEngine';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useCustomersStore } from '../src/modules/clientes/customersStore';
import { useKitsGalleryStore } from '../src/modules/kits_galeria/kitsGalleryStore';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { NewRentalWizard } from '../src/modules/locacao/NewRentalWizard';
import { checkItemAvailabilityForRental } from '../src/modules/locacao/rentalAvailabilityEngine';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { QuotesView } from '../src/modules/orcamentos/QuotesView';
import { isQuoteExpired, useQuotesStore } from '../src/modules/orcamentos/quotesStore';
import { WhatsAppView } from '../src/modules/whatsapp/WhatsAppView';
import { useWhatsAppStore } from '../src/modules/whatsapp/whatsappStore';

function resetAllStores(): void {
  useAccessStore.setState({
    users: [
      {
        id: 'usr-admin-demo',
        nome: 'Erasmo Júnior',
        email: 'erasmo.teste@zinc.com.br',
        telefone: '(11) 98888-1000',
        cargo: 'Administrador',
        papelId: 'admin',
        ativo: true,
        pinPdv: '9999',
        comissaoPercent: 0,
        senhaHash: hashPasswordWithSalt('TesteAdmin@99'),
        demonstracao: false,
      },
      {
        id: 'usr-atend-demo',
        nome: 'Ana Paula Mendes',
        email: 'ana.teste@zinc.com.br',
        telefone: '(11) 97777-2020',
        cargo: 'Consultora de Eventos',
        papelId: 'atendimento',
        ativo: true,
        pinPdv: '8888',
        comissaoPercent: 5,
        senhaHash: hashPasswordWithSalt('TesteAtend@88'),
        demonstracao: false,
      },
    ],
    currentUserId: 'usr-admin-demo',
    isAuthenticated: true,
  });
  useRentalsStore.getState().resetDemoRentals();
  useAdvancedRentalsStore.setState({ optionHolds: [], waitlist: [], addendums: [] });
  useQuotesStore.getState().resetDemoQuotes();
  useWhatsAppStore.getState().resetDemoWhatsApp();
  useCustomersStore.getState().resetDemoCustomers();
  useCatalogStore.getState().resetDemoCatalog();
}

describe('Reservas 24h, bloqueio de conflitos e travas de conversão (Tarefa 18)', () => {
  beforeEach(() => {
    resetAllStores();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('abate reservas temporárias 24h ativas no motor de disponibilidade e na calculadora, ignorando expiradas ou liberadas', () => {
    const product = useCatalogStore.getState().items.find((i) => i.id === 'prd-bol-001')!;
    const kits = useKitsGalleryStore.getState().kits;
    const holdQty = Math.max(1, product.estoqueTotal - 1);
    const activeHold = useAdvancedRentalsStore.getState().createOptionHold({
      clienteNome: 'Lucas & Camila Ferreira',
      clienteTelefone: '(11) 99123-4455',
      productId: product.id,
      produtoNome: product.nome,
      quantidade: holdQty,
      dataRetirada: '2027-03-10',
      dataDevolucao: '2027-03-12',
      expiraEmIso: new Date(Date.now() + 24 * 3600_000).toISOString(),
    });

    const reportActive = checkItemAvailabilityForRental(
      product,
      5,
      '2027-03-10',
      '2027-03-12',
      useCatalogStore.getState().items,
      [],
      [],
      [],
      { optionHolds: [activeHold] }
    );
    expect(reportActive.availableQty).toBe(Math.max(0, product.estoqueTotal - holdQty));
    expect(reportActive.conflicts.some((c) => c.contratoNumero === 'OPÇÃO 24H')).toBe(true);

    // Calculadora também respeita reservas 24h ativas
    const calc = resolveEventCalculation({
      input: {
        eventoTipo: 'casamento',
        formatoMesas: 'banquete_redondo',
        lugaresPorMesa: 8,
        convidados: 40,
        criancas: 0,
        incluirTextil: false,
        incluirLoucas: false,
        incluirBuffet: false,
        incluirBar: false,
        incluirDecoracao: true,
        margemSegurancaPercent: 0,
        dataRetirada: '2027-03-10',
        dataEvento: '2027-03-11',
        dataDevolucao: '2027-03-12',
        incluirFrete: false,
        freteCents: 0,
        descontoPercent: 0,
      },
      catalog: useCatalogStore.getState().items,
      rentals: [],
      maintenanceOrders: [],
      thirdPartyItems: [],
      overridesProductId: { boleiras: product.id },
      overridesQty: { boleiras: 5 },
      kits,
      optionHolds: [activeHold],
    });
    const boleirasLine = calc.lines.find((l) => l.key === 'boleiras')!;
    expect(boleirasLine.disponivelQty).toBe(Math.max(0, product.estoqueTotal - holdQty));
    expect(calc.summary.itensComFalta).toBeGreaterThan(0);

    // Reserva liberada não bloqueia estoque
    useAdvancedRentalsStore.getState().releaseOptionHold(activeHold.id);
    const reportReleased = checkItemAvailabilityForRental(
      product,
      5,
      '2027-03-10',
      '2027-03-12',
      useCatalogStore.getState().items,
      [],
      [],
      [],
      { optionHolds: useAdvancedRentalsStore.getState().optionHolds }
    );
    expect(reportReleased.availableQty).toBe(product.estoqueTotal);
    expect(reportReleased.conflicts).toHaveLength(0);

    // Reserva expirada também não bloqueia estoque
    const expiredHold = {
      ...activeHold,
      id: 'hold-exp-1',
      status: 'ativa' as const,
      expiraEmIso: '2020-01-01T00:00:00.000Z',
    };
    const reportExpired = checkItemAvailabilityForRental(
      product,
      5,
      '2027-03-10',
      '2027-03-12',
      useCatalogStore.getState().items,
      [],
      [],
      [],
      { optionHolds: [expiredHold] }
    );
    expect(reportExpired.availableQty).toBe(product.estoqueTotal);
  });

  it('bloqueia criação de locação em conflito de estoque e permite exceção somente ao Administrador com auditoria', () => {
    const product = useCatalogStore.getState().items.find((i) => i.id === 'prd-bol-001')!;
    const template = useRentalsStore.getState().rentals[0];

    // Reserva todo o estoque via opção 24h ativa
    useAdvancedRentalsStore.getState().createOptionHold({
      clienteNome: 'Cliente A',
      clienteTelefone: '(11) 99999-0000',
      productId: product.id,
      produtoNome: product.nome,
      quantidade: product.estoqueTotal,
      dataRetirada: '2027-04-10',
      dataDevolucao: '2027-04-12',
      expiraEmIso: new Date(Date.now() + 24 * 3600_000).toISOString(),
    });

    const { id: _id, numero: _num, criadoEm: _ce, atualizadoEm: _ae, historico: _h, demonstracao: _d, ...base } = template;
    const payload = {
      ...base,
      clienteId: 'cli-2',
      clienteNome: 'Fernanda Martins',
      clienteTelefone: '(11) 98765-3210',
      clienteDocumento: '111.222.333-44',
      eventoTipo: 'Aniversário',
      localEvento: 'Salão Teste',
      dataRetirada: '2027-04-10',
      dataEvento: '2027-04-11',
      dataDevolucaoPrevista: '2027-04-12',
      itens: [
        {
          id: 'li-conf-1',
          productId: product.id,
          codigo: product.codigo,
          nome: product.nome,
          tipo: 'produto' as const,
          quantidade: 2,
          valorUnitarioCents: product.valorLocacaoCents,
          valorReposicaoCents: product.valorReposicaoCents,
          checkedOutQty: 0,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ],
      subtotalCents: product.valorLocacaoCents * 2,
      descontoCents: 0,
      freteCents: 0,
      caucaoCents: 0,
      totalCents: product.valorLocacaoCents * 2,
      valorPagoCents: 0,
      saldoCents: product.valorLocacaoCents * 2,
      sinalPercent: 50,
      pagamentoMetodo: 'pix' as const,
      status: 'confirmada' as const,
      atendente: 'Ana Paula Mendes',
      contratoAssinado: false,
    };

    // Usuário não administrador não pode criar nem com allowStockConflict: true
    useAccessStore.setState({ currentUserId: 'usr-atend-demo' });
    expect(() =>
      useRentalsStore.getState().createRental(payload, 'Ana Paula Mendes', { allowStockConflict: true })
    ).toThrow(/Conflito de estoque/);

    // Administrador sem confirmação explícita também é bloqueado
    useAccessStore.setState({ currentUserId: 'usr-admin-demo' });
    expect(() =>
      useRentalsStore.getState().createRental(payload, 'Erasmo Júnior')
    ).toThrow(/Conflito de estoque/);

    // Administrador autorizando exceção cria a locação e grava histórico + auditoria
    const beforeLogs = useAccessStore.getState().auditLogs.length;
    const created = useRentalsStore.getState().createRental(payload, 'Erasmo Júnior', {
      allowStockConflict: true,
      conflictReason: 'Reposição extra combinada com parceiro.',
    });
    expect(created.id).toBeTruthy();
    expect(created.historico.some((h) => h.acao.includes('Exceção de conflito autorizada (Admin)'))).toBe(true);

    const afterLogs = useAccessStore.getState().auditLogs;
    expect(afterLogs.length).toBe(beforeLogs + 1);
    expect(afterLogs[0].acao).toBe('Exceção de estoque autorizada');
    expect(afterLogs[0].detalhe).toContain('Reposição extra combinada com parceiro');
  });

  it('gera hold ao criar orçamento, libera na recusa e bloqueia conversão de recusados, expirados, duplicados ou em conflito', () => {
    useRentalsStore.setState({ rentals: [] });
    const product = useCatalogStore.getState().items.find((i) => i.id === 'prd-bol-001')!;
    const quotesStore = useQuotesStore.getState();

    // Cria orçamento válido que consome todo o estoque via hold vinculado
    const qValid = quotesStore.createQuote({
      clienteId: 'cli-1',
      clienteNome: 'Lucas & Camila Ferreira',
      clienteTelefone: '(11) 99123-4455',
      eventoTipo: 'Casamento',
      convidados: 60,
      localEvento: 'Chácara Bela Vista',
      dataRetirada: '2027-05-14',
      dataEvento: '2027-05-15',
      dataDevolucaoPrevista: '2027-05-17',
      validadeAte: '2027-05-10',
      atendente: 'Erasmo Júnior',
      holdOption24h: true,
      itens: [
        {
          id: 'qi-val-1',
          productId: product.id,
          codigo: product.codigo,
          nome: product.nome,
          tipo: 'produto',
          quantidade: product.estoqueTotal,
          valorUnitarioCents: product.valorLocacaoCents,
          valorReposicaoCents: product.valorReposicaoCents,
        },
      ],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: '',
    });

    const createdHolds = useAdvancedRentalsStore
      .getState()
      .optionHolds.filter((h) => h.quoteId === qValid.id && h.status === 'ativa');
    expect(createdHolds.length).toBe(1);

    // Segundo orçamento sem reserva própria vê o conflito reservado pelo primeiro
    const qSecond = useQuotesStore.getState().createQuote({
      clienteId: 'cli-2',
      clienteNome: 'Fernanda Martins',
      clienteTelefone: '(11) 98765-3210',
      eventoTipo: 'Aniversário',
      convidados: 30,
      localEvento: 'Espaço Jardim',
      dataRetirada: '2027-05-14',
      dataEvento: '2027-05-15',
      dataDevolucaoPrevista: '2027-05-17',
      validadeAte: '2027-05-10',
      atendente: 'Ana',
      holdOption24h: false,
      itens: [
        {
          id: 'qi-sec-1',
          productId: product.id,
          codigo: product.codigo,
          nome: product.nome,
          tipo: 'produto',
          quantidade: 3,
          valorUnitarioCents: product.valorLocacaoCents,
          valorReposicaoCents: product.valorReposicaoCents,
        },
      ],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: '',
    });

    // Não-admin é bloqueado ao tentar converter o segundo orçamento por força do hold do primeiro
    useAccessStore.setState({ currentUserId: 'usr-atend-demo' });
    const blockedConflict = useQuotesStore.getState().convertQuoteToRental(qSecond.id, 'Ana Paula Mendes');
    expect(blockedConflict.ok).toBe(false);
    expect(blockedConflict.canAdminOverride).toBe(false);

    // Primeiro orçamento converte normalmente ignorando o próprio hold, e marca o hold como 'convertida'
    const okConv = useQuotesStore.getState().convertQuoteToRental(qValid.id, 'Ana Paula Mendes');
    expect(okConv.ok).toBe(true);
    expect(
      useAdvancedRentalsStore
        .getState()
        .optionHolds.find((h) => h.quoteId === qValid.id)?.status
    ).toBe('convertida');

    // Bloqueia dupla conversão mesmo se alguém tentar novamente
    const dupConv = useQuotesStore.getState().convertQuoteToRental(qValid.id, 'Erasmo Júnior');
    expect(dupConv.ok).toBe(false);
    expect(dupConv.error).toContain('já foi convertido');

    // Orçamento com hold próprio que é recusado libera o hold automaticamente
    const qHoldToRefuse = useQuotesStore.getState().createQuote({
      clienteId: 'cli-2',
      clienteNome: 'Fernanda Martins',
      clienteTelefone: '(11) 98765-3210',
      eventoTipo: 'Noivado',
      convidados: 20,
      localEvento: 'Espaço Jardim',
      dataRetirada: '2027-08-14',
      dataEvento: '2027-08-15',
      dataDevolucaoPrevista: '2027-08-17',
      validadeAte: '2027-08-10',
      atendente: 'Ana',
      holdOption24h: true,
      itens: [
        {
          id: 'qi-ref-1',
          productId: product.id,
          codigo: product.codigo,
          nome: product.nome,
          tipo: 'produto',
          quantidade: 2,
          valorUnitarioCents: product.valorLocacaoCents,
          valorReposicaoCents: product.valorReposicaoCents,
        },
      ],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: '',
    });
    expect(
      useAdvancedRentalsStore
        .getState()
        .optionHolds.find((h) => h.quoteId === qHoldToRefuse.id)?.status
    ).toBe('ativa');

    useQuotesStore.getState().updateQuoteStatus(qHoldToRefuse.id, 'recusado', 'Desistência');
    expect(
      useAdvancedRentalsStore
        .getState()
        .optionHolds.find((h) => h.quoteId === qHoldToRefuse.id)?.status
    ).toBe('liberada');

    // Bloqueia converter orçamento recusado
    const refusedConv = useQuotesStore.getState().convertQuoteToRental(qHoldToRefuse.id, 'Erasmo Júnior');
    expect(refusedConv.ok).toBe(false);
    expect(refusedConv.error).toContain('recusado');

    // Bloqueia converter orçamento vencido pela data (mesmo que status ainda seja 'enviado')
    const overdueQuote = useQuotesStore.getState().createQuote({
      clienteId: 'cli-1',
      clienteNome: 'Lucas & Camila Ferreira',
      clienteTelefone: '(11) 99123-4455',
      eventoTipo: 'Jantar',
      convidados: 20,
      localEvento: 'Casa',
      dataRetirada: '2027-06-10',
      dataEvento: '2027-06-11',
      dataDevolucaoPrevista: '2027-06-12',
      validadeAte: '2020-01-01',
      atendente: 'Ana',
      itens: [
        {
          id: 'qi-ov-1',
          productId: product.id,
          codigo: product.codigo,
          nome: product.nome,
          tipo: 'produto',
          quantidade: 1,
          valorUnitarioCents: product.valorLocacaoCents,
          valorReposicaoCents: product.valorReposicaoCents,
        },
      ],
      freteCents: 0,
      descontoCents: 0,
      sinalPercent: 50,
      mostrarValorUnitario: true,
      observacoes: '',
    });
    expect(isQuoteExpired(overdueQuote)).toBe(true);
    const overdueConv = useQuotesStore.getState().convertQuoteToRental(overdueQuote.id, 'Erasmo Júnior');
    expect(overdueConv.ok).toBe(false);
    expect(overdueConv.error).toMatch(/vencido|expirado/i);

    useQuotesStore.getState().updateQuoteStatus(overdueQuote.id, 'expirado');
    const explicitExpConv = useQuotesStore.getState().convertQuoteToRental(overdueQuote.id, 'Erasmo Júnior');
    expect(explicitExpConv.ok).toBe(false);
    expect(explicitExpConv.error).toMatch(/expirado/i);
  });

  it('exige cliente cadastrado válido, itens reais e respeito ao estoque na conversão do funil WhatsApp', () => {
    const store = useWhatsAppStore.getState();

    // Sem cliente e sem itens
    expect(store.convertFunnelCardToRental('fn-2', 'Ana').ok).toBe(false);

    // Cliente inexistente
    const fakeCustomer = store.convertFunnelCardToRental('fn-2', 'Ana', {
      clienteId: 'cli-nao-existe',
      itens: [{ productId: 'prd-bol-001', tipo: 'produto', quantidade: 1 }],
    });
    expect(fakeCustomer.ok).toBe(false);

    // Lista de itens vazia
    const noItems = store.convertFunnelCardToRental('fn-2', 'Ana', {
      clienteId: 'cli-1',
      itens: [],
    });
    expect(noItems.ok).toBe(false);

    // Lead perdido não converte
    store.moveFunnelCard('fn-4', 'perdido');
    const lost = store.convertFunnelCardToRental('fn-4', 'Ana', {
      clienteId: 'cli-1',
      itens: [{ productId: 'prd-bol-001', tipo: 'produto', quantidade: 1 }],
    });
    expect(lost.ok).toBe(false);

    // Conversão válida com kit gera locação real e bloqueia re-conversão
    const kit = useKitsGalleryStore.getState().kits.find((k) => k.ativo)!;
    const valid = useWhatsAppStore.getState().convertFunnelCardToRental('fn-2', 'Erasmo Júnior', {
      clienteId: 'cli-1',
      itens: [{ productId: kit.id, tipo: 'kit', quantidade: 1 }],
      dataRetirada: '2027-07-09',
      dataEvento: '2027-07-10',
      dataDevolucaoPrevista: '2027-07-12',
    });
    expect(valid.ok).toBe(true);
    const rental = useRentalsStore.getState().rentals.find((r) => r.numero === valid.rentalNumero)!;
    expect(rental.clienteId).toBe('cli-1');
    expect(rental.itens[0].tipo).toBe('kit');
    expect(rental.itens[0].nome).toContain(kit.nome);

    const dup = useWhatsAppStore.getState().convertFunnelCardToRental('fn-2', 'Erasmo Júnior', {
      clienteId: 'cli-1',
      itens: [{ productId: kit.id, tipo: 'kit', quantidade: 1 }],
    });
    expect(dup.ok).toBe(false);
  });

  it('renderiza NewRentalWizard, QuotesView e WhatsAppView em SSR sem erros', () => {
    const wizardHtml = renderToStaticMarkup(
      React.createElement(NewRentalWizard, {
        actorName: 'Erasmo Júnior',
        onFinished: () => {},
        onNotify: () => {},
      })
    );
    expect(wizardHtml).toContain('Resumo da locação');

    const quotesHtml = renderToStaticMarkup(
      React.createElement(QuotesView, {
        actorName: 'Erasmo Júnior',
        onNotify: () => {},
        onOpenRentals: () => {},
      })
    );
    expect(quotesHtml).toContain('Orçamentos');

    const waHtml = renderToStaticMarkup(
      React.createElement(WhatsAppView, {
        actorName: 'Erasmo Júnior',
        onNotify: () => {},
      })
    );
    expect(waHtml).toContain('Central de WhatsApp');
  });
});
