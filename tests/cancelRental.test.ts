import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import type { RentalRules } from '../src/modules/acesso/types';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { ContractPrintPreviewModal } from '../src/modules/contratos/ContractPrintPreviewModal';
import { useContractsStore } from '../src/modules/contratos/contractsStore';
import {
  buildAllReceivables,
  useFinanceStore,
} from '../src/modules/financeiro/financeStore';
import { useKitsGalleryStore } from '../src/modules/kits_galeria/kitsGalleryStore';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { CancelRentalModal } from '../src/modules/locacao/CancelRentalModal';
import { checkItemAvailabilityForRental } from '../src/modules/locacao/rentalAvailabilityEngine';
import {
  computeRentalCancellationSummary,
  useRentalsStore,
} from '../src/modules/locacao/rentalsStore';
import type { RentalContract } from '../src/modules/locacao/types';

const TEST_RULES: RentalRules = {
  ...useAccessStore.getState().rentalRules,
  cancelamentoFaixa30DiasPercent: 20,
  cancelamentoFaixa15DiasPercent: 50,
  cancelamentoFaixa7DiasPercent: 100,
};

function makeRental(overrides: Partial<RentalContract> = {}): RentalContract {
  const prod = useCatalogStore
    .getState()
    .items.find((i) => i.tipo !== 'servico' && !i.excluidoEm && i.estoqueTotal >= 10)!;

  return {
    id: 'loc-cancel-test',
    numero: 'LOC-2026-9901',
    clienteId: 'cli-test',
    clienteNome: 'Cliente Teste Cancelamento',
    clienteTelefone: '(11) 99999-0000',
    clienteDeRisco: false,
    autorizadosResumo: '',
    eventoTipo: 'Aniversário',
    convidados: 50,
    dataRetirada: '2027-01-20',
    horaRetirada: '09:00',
    dataEvento: '2027-01-21',
    horaEvento: '18:00',
    dataDevolucaoPrevista: '2027-01-23',
    horaDevolucao: '14:00',
    janelaEntrega: '09:00 às 12:00',
    localEvento: 'Salão Teste',
    enderecoEntrega: 'Rua A, 100',
    equipeResponsavel: 'Equipe Teste',
    itens: [
      {
        id: 'li-c1',
        productId: prod.id,
        codigo: prod.codigo,
        nome: prod.nome,
        tipo: 'produto',
        quantidade: 4,
        valorUnitarioCents: 10000,
        valorReposicaoCents: 50000,
        checkedOutQty: 0,
        returnedOkQty: 0,
        returnedBrokenQty: 0,
        returnedLostQty: 0,
      },
    ],
    subtotalCents: 40000,
    descontoCents: 0,
    freteCents: 0,
    montagemCents: 0,
    taxaUrgenciaCents: 0,
    caucaoCents: 10000,
    cobrancaDanosCents: 0,
    totalCents: 40000,
    sinalPercent: 30,
    sinalSugeridoCents: 12000, // R$ 120,00
    valorPagoCents: 0,
    saldoCents: 40000,
    vencimentoSaldo: '2027-01-18',
    status: 'confirmada',
    statusPagamento: 'sinal_pago',
    contratoAssinado: false,
    pagamentos: [],
    historico: [],
    criadoEm: '2026-12-01T10:00:00.000Z',
    atualizadoEm: '2026-12-01T10:00:00.000Z',
    demonstracao: false,
    ...overrides,
  };
}

describe('Tarefa 17 — Cancelamento de locação', () => {
  const initialRentals = useRentalsStore.getState().rentals;
  const initialContracts = useContractsStore.getState().contracts;
  const initialPayables = useFinanceStore.getState().payables;
  const initialDeposits = useFinanceStore.getState().deposits;
  const initialAddendums = useAdvancedRentalsStore.getState().addendums;
  const initialAudit = useAccessStore.getState().auditLogs;

  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    useRentalsStore.setState({ rentals: initialRentals });
    useContractsStore.setState({ contracts: initialContracts });
    useFinanceStore.setState({ payables: initialPayables, deposits: initialDeposits });
    useAdvancedRentalsStore.setState({
      addendums: initialAddendums,
      lastAddendumError: null,
    });
    useAccessStore.setState({ auditLogs: initialAudit });
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
  });

  it('aplica faixas de retenção somente sobre o sinal, devolvendo 100% do excedente e da caução', () => {
    const rental = makeRental({
      dataEvento: '2027-01-21',
      sinalSugeridoCents: 12000, // R$ 120,00
      valorPagoCents: 30000, // R$ 300,00 (R$ 120 sinal + R$ 180 excedente)
      pagamentos: [
        {
          id: 'p1',
          data: '2026-12-01',
          objetivo: 'sinal',
          metodo: 'pix',
          valorCents: 12000,
          liquidoCents: 12000,
        },
        {
          id: 'p2',
          data: '2026-12-05',
          objetivo: 'saldo',
          metodo: 'pix',
          valorCents: 18000,
          liquidoCents: 18000,
        },
        {
          id: 'p3',
          data: '2026-12-05',
          objetivo: 'caucao',
          metodo: 'pix',
          valorCents: 10000, // R$ 100,00 caução
          liquidoCents: 10000,
        },
      ],
    });

    // 31 dias antes -> 20% sobre R$ 120 = R$ 24 retido; reembolso locação = 96 + 180 = 276; total c/ caução = 376
    const s30 = computeRentalCancellationSummary(rental, TEST_RULES, '2026-12-21');
    expect(s30.daysBeforeEvent).toBe(31);
    expect(s30.retencaoPercent).toBe(20);
    expect(s30.sinalBaseCents).toBe(12000);
    expect(s30.excedenteLocacaoCents).toBe(18000);
    expect(s30.caucaoPagaCents).toBe(10000);
    expect(s30.retencaoCents).toBe(2400);
    expect(s30.reembolsoLocacaoCents).toBe(27600);
    expect(s30.reembolsoTotalCents).toBe(37600);

    // 20 dias antes -> 50% sobre R$ 120 = R$ 60 retido; reembolso total = 60 + 180 + 100 = 340
    const s15 = computeRentalCancellationSummary(rental, TEST_RULES, '2027-01-01');
    expect(s15.daysBeforeEvent).toBe(20);
    expect(s15.retencaoPercent).toBe(50);
    expect(s15.retencaoCents).toBe(6000);
    expect(s15.reembolsoTotalCents).toBe(34000);

    // 3 dias antes -> 100% sobre R$ 120 = R$ 120 retido; reembolso total = 0 + 180 + 100 = 280
    const s7 = computeRentalCancellationSummary(rental, TEST_RULES, '2027-01-18');
    expect(s7.daysBeforeEvent).toBe(3);
    expect(s7.retencaoPercent).toBe(100);
    expect(s7.retencaoCents).toBe(12000);
    expect(s7.reembolsoLocacaoCents).toBe(18000);
    expect(s7.reembolsoTotalCents).toBe(28000);
  });

  it('libera imediatamente o estoque (inclusive de kit), preserva pagamentos e exclui contas a receber', () => {
    const kit = useKitsGalleryStore.getState().kits.find((k) => k.itens.length > 0)!;
    const comp = kit.itens[0];
    const prod = useCatalogStore.getState().items.find((i) => i.id === comp.productId)!;

    const created = useRentalsStore.getState().createRental(
      {
        ...makeRental({
          id: undefined,
          numero: undefined,
          itens: [
            {
              id: 'li-kit-1',
              productId: kit.id,
              codigo: kit.codigo,
              nome: kit.nome,
              tipo: 'kit',
              quantidade: 1,
              valorUnitarioCents: kit.precoKitCents,
              valorReposicaoCents: 0,
              checkedOutQty: 0,
              returnedOkQty: 0,
              returnedBrokenQty: 0,
              returnedLostQty: 0,
            },
          ],
          pagamentos: [
            {
              id: 'pg-keep',
              data: '2026-12-10',
              objetivo: 'sinal',
              metodo: 'pix',
              valorCents: 12000,
              liquidoCents: 12000,
            },
          ],
          valorPagoCents: 12000,
          saldoCents: 28000,
        }),
      } as Omit<
        RentalContract,
        'id' | 'numero' | 'historico' | 'criadoEm' | 'atualizadoEm' | 'demonstracao'
      >,
      'Teste'
    );

    const allCatalog = useCatalogStore.getState().items;
    const allKits = useKitsGalleryStore.getState().kits;
    const availBefore = checkItemAvailabilityForRental(
      prod,
      comp.quantidade,
      '2027-01-20',
      '2027-01-23',
      allCatalog,
      useRentalsStore.getState().rentals,
      [],
      [],
      { kits: allKits }
    );

    const res = useRentalsStore.getState().cancelRental(
      created.id,
      'Cliente adiou o evento',
      'Gestora Teste',
      { rules: TEST_RULES, todayIso: '2026-12-21', canCancelSigned: true }
    );
    expect(res.ok).toBe(true);
    expect(res.summary?.retencaoCents).toBe(2400);
    expect(res.summary?.reembolsoTotalCents).toBe(9600);

    const updated = useRentalsStore.getState().rentals.find((r) => r.id === created.id)!;
    expect(updated.status).toBe('cancelada');
    expect(updated.saldoCents).toBe(0);
    expect(updated.pagamentos).toHaveLength(1);
    expect(updated.historico[0].acao).toBe('Locação cancelada');
    expect(updated.historico[0].detalhe).toContain('Cliente adiou o evento');

    const availAfter = checkItemAvailabilityForRental(
      prod,
      comp.quantidade,
      '2027-01-20',
      '2027-01-23',
      allCatalog,
      useRentalsStore.getState().rentals,
      [],
      [],
      { kits: allKits }
    );
    expect(availAfter.availableQty - availBefore.availableQty).toBe(comp.quantidade);

    // Financeiro exclui contas a receber da locação cancelada e de aditivo não pago dela
    const receivables = buildAllReceivables({
      rentals: [updated],
      addendums: [
        {
          id: 'adt-cancel-1',
          numero: 'ADT-001',
          rentalId: updated.id,
          rentalNumero: updated.numero,
          clienteNome: updated.clienteNome,
          tipo: 'acrescentar_item',
          descricao: 'Extra teste',
          diferencaCents: 5000,
          versaoContrato: 2,
          assinado: false,
          criadoEm: '2026-12-12T10:00:00.000Z',
          criadoPor: 'Teste',
        },
      ],
      sales: [],
      manualReceivables: [],
      linkedOverrides: {},
      rentalRules: TEST_RULES,
      todayIso: '2026-12-21',
    });
    expect(receivables).toHaveLength(0);
  });

  it('cria conta a pagar de reembolso sem duplicar e cancela contrato vinculado', () => {
    const rental = makeRental({
      id: 'loc-refund-dup',
      numero: 'LOC-2026-9902',
      contratoAssinado: false,
      pagamentos: [
        {
          id: 'pg-r1',
          data: '2026-12-10',
          objetivo: 'sinal',
          metodo: 'pix',
          valorCents: 12000,
          liquidoCents: 12000,
        },
      ],
      valorPagoCents: 12000,
      saldoCents: 28000,
    });
    useRentalsStore.setState({ rentals: [rental, ...initialRentals] });

    const { company, rentalRules } = useAccessStore.getState();
    const doc = useContractsStore
      .getState()
      .generateFromRental(rental, 'retirada_cliente', company, undefined, rentalRules, 'Teste');

    const res = useRentalsStore.getState().cancelRental(
      rental.id,
      'Cancelamento solicitado',
      'Gestora',
      { rules: TEST_RULES, todayIso: '2026-12-21' }
    );
    expect(res.ok).toBe(true);

    const canceledContracts = useContractsStore
      .getState()
      .cancelContractsByRentalId(rental.id, 'Cancelamento solicitado', 'Gestora');
    expect(canceledContracts).toBe(1);
    const updatedDoc = useContractsStore.getState().contracts.find((c) => c.id === doc.id)!;
    expect(updatedDoc.status).toBe('cancelado');
    expect(updatedDoc.historico[0].acao).toBe('Contrato cancelado');

    // Chamar duas vezes não deve duplicar a conta a pagar
    const p1 = useFinanceStore.getState().createCancellationRefundPayable({
      rentalId: rental.id,
      rentalNumero: rental.numero,
      clienteNome: rental.clienteNome,
      valorCents: res.summary!.reembolsoTotalCents,
      motivo: 'Cancelamento solicitado',
      actorName: 'Gestora',
    });
    const p2 = useFinanceStore.getState().createCancellationRefundPayable({
      rentalId: rental.id,
      rentalNumero: rental.numero,
      clienteNome: rental.clienteNome,
      valorCents: res.summary!.reembolsoTotalCents,
      motivo: 'Cancelamento solicitado',
      actorName: 'Gestora',
    });

    expect(p1).not.toBeNull();
    expect(p2?.id).toBe(p1?.id);
    const matches = useFinanceStore
      .getState()
      .payables.filter((p) => p.observacao?.includes(`[REEMBOLSO:${rental.id}]`));
    expect(matches).toHaveLength(1);
    expect(matches[0].valorCents).toBe(9600);
  });

  it('bloqueia cancelamento com motivo vazio, status proibido ou contrato assinado sem permissão', () => {
    const emptyReason = makeRental({ id: 'loc-b0', status: 'confirmada' });
    const naRua = makeRental({ id: 'loc-b1', status: 'na_rua' });
    const devolvida = makeRental({ id: 'loc-b2', status: 'devolvida' });
    const finalizada = makeRental({ id: 'loc-b3', status: 'finalizada' });
    const cancelada = makeRental({ id: 'loc-b4', status: 'cancelada' });
    const assinada = makeRental({ id: 'loc-b5', status: 'confirmada', contratoAssinado: true });

    useRentalsStore.setState({
      rentals: [emptyReason, naRua, devolvida, finalizada, cancelada, assinada, ...initialRentals],
    });

    expect(useRentalsStore.getState().cancelRental(emptyReason.id, '   ', 'Teste').ok).toBe(false);
    expect(useRentalsStore.getState().cancelRental(naRua.id, 'Motivo', 'Teste').ok).toBe(false);
    expect(useRentalsStore.getState().cancelRental(devolvida.id, 'Motivo', 'Teste').ok).toBe(false);
    expect(useRentalsStore.getState().cancelRental(finalizada.id, 'Motivo', 'Teste').ok).toBe(
      false
    );
    expect(useRentalsStore.getState().cancelRental(cancelada.id, 'Motivo', 'Teste').ok).toBe(false);

    // Contrato assinado sem permissão
    const blockedSigned = useRentalsStore.getState().cancelRental(
      assinada.id,
      'Motivo válido',
      'Atendente',
      { canCancelSigned: false }
    );
    expect(blockedSigned.ok).toBe(false);
    expect(blockedSigned.error).toContain('Cancelar contrato assinado');

    // Contrato assinado com permissão funciona
    const allowedSigned = useRentalsStore.getState().cancelRental(
      assinada.id,
      'Acordo entre as partes',
      'Dono',
      { canCancelSigned: true, rules: TEST_RULES, todayIso: '2026-12-21' }
    );
    expect(allowedSigned.ok).toBe(true);
    expect(
      useRentalsStore.getState().rentals.find((r) => r.id === assinada.id)?.status
    ).toBe('cancelada');
  });

  it('renderiza CancelRentalModal via SSR com resumo de retenção e reembolso', () => {
    const rental = makeRental({
      numero: 'LOC-2026-9955',
      sinalSugeridoCents: 12000,
      valorPagoCents: 12000,
      pagamentos: [
        {
          id: 'p-ssr',
          data: '2026-12-10',
          objetivo: 'sinal',
          metodo: 'pix',
          valorCents: 12000,
          liquidoCents: 12000,
        },
      ],
    });
    const html = renderToStaticMarkup(
      React.createElement(CancelRentalModal, {
        rental,
        onClose: () => {},
        onConfirm: () => {},
      })
    );
    expect(html).toContain('Cancelar locação');
    expect(html).toContain('LOC-2026-9955');
    expect(html).toContain('Motivo do cancelamento');
    expect(html).toContain('Total a reembolsar ao cliente');
  });

  it('bloqueia pagamento, aditivo, geração/assinatura de contrato e devolve caução em custódia ao cancelar', () => {
    const rental = makeRental({
      id: 'loc-guards-17',
      numero: 'LOC-2026-9966',
      status: 'confirmada',
      contratoAssinado: false,
    });
    useRentalsStore.setState({ rentals: [rental, ...initialRentals] });

    const { company, rentalRules } = useAccessStore.getState();
    const doc = useContractsStore
      .getState()
      .generateFromRental(rental, 'retirada_cliente', company, undefined, rentalRules, 'Teste');

    useFinanceStore.getState().registerDepositAction({
      action: 'receber',
      rentalId: rental.id,
      rentalNumero: rental.numero,
      clienteNome: rental.clienteNome,
      valorCents: 25000,
      contaId: 'acc-banco',
      actorName: 'Teste',
    });

    const cancelRes = useRentalsStore.getState().cancelRental(rental.id, 'Desistência', 'Gestora');
    expect(cancelRes.ok).toBe(true);
    useContractsStore.getState().cancelContractsByRentalId(rental.id, 'Desistência', 'Gestora');
    const releasedCount = useFinanceStore
      .getState()
      .releaseDepositsForCancelledRental(rental.id, rental.numero, 'Gestora');
    expect(releasedCount).toBe(1);

    const depAfter = useFinanceStore
      .getState()
      .deposits.find((d) => d.rentalId === rental.id)!;
    expect(depAfter.status).toBe('devolvido');
    expect(depAfter.valorDevolvidoCents).toBe(25000);

    // Não deve registrar novo pagamento em locação cancelada
    useRentalsStore.getState().recordPayment(
      rental.id,
      [
        {
          data: '2026-12-22',
          objetivo: 'saldo',
          metodo: 'pix',
          valorCents: 10000,
          liquidoCents: 10000,
        },
      ],
      'Atendente'
    );
    const canceledRental = useRentalsStore.getState().rentals.find((r) => r.id === rental.id)!;
    expect(canceledRental.pagamentos).toHaveLength(0);

    // Não deve assinar contrato cancelado nem criar aditivo em locação cancelada
    const signRes = useContractsStore.getState().signOnScreen(
      doc.id,
      {
        clienteNome: rental.clienteNome,
        clienteDataUrl: 'data:image/png;base64,abc',
        empresaNome: 'ZiNC',
        empresaDataUrl: 'data:image/png;base64,def',
      },
      'Atendente'
    );
    expect(signRes.ok).toBe(false);

    const adtRes = useAdvancedRentalsStore.getState().createAddendum(
      {
        rentalId: rental.id,
        tipo: 'ajustar_valor',
        descricao: 'Tentativa inválida',
        manualDiffCents: 5000,
      },
      TEST_RULES,
      'Atendente'
    );
    expect(adtRes).toBeNull();
    expect(useAdvancedRentalsStore.getState().lastAddendumError).toContain('cancelada');

    // ContractPrintPreviewModal para locação cancelada sem contrato exibe aviso somente leitura
    const canceledNoContract = makeRental({
      id: 'loc-cancel-nodoc',
      numero: 'LOC-2026-9977',
      status: 'cancelada',
    });
    const modalHtml = renderToStaticMarkup(
      React.createElement(ContractPrintPreviewModal, {
        open: true,
        rental: canceledNoContract,
        actorName: 'Teste',
        onClose: () => {},
        onNotify: () => {},
      })
    );
    expect(modalHtml).toContain('Locação cancelada sem contrato gerado');
    expect(modalHtml).toContain('Contrato cancelado (somente consulta)');
  });
});
