import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import {
  allocateAmountByWeights,
  buildCashFlowSeries,
  buildInstallmentSchedule,
  computeMonthlyDre,
  computeReceivableState,
  parseStatementFileText,
} from '../src/modules/financeiro/financeCalculations';
import {
  buildAllPayables,
  buildAllReceivables,
  computeSellerCommissions,
  useFinanceStore,
} from '../src/modules/financeiro/financeStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { usePdvStore } from '../src/modules/pdv/pdvStore';
import type { ReceivableItem } from '../src/modules/financeiro/types';

describe('Financeiro (Prompt 18)', () => {
  beforeEach(() => {
    useRentalsStore.getState().resetDemoRentals();
    usePdvStore.getState().resetDemoPdv();
    useFinanceStore.getState().resetDemoFinance();
  });

  it('calcula parcelas e rateio em centavos sem perder nem gerar 1 centavo', () => {
    const schedule = buildInstallmentSchedule({
      totalCents: 10000, // R$ 100,00 em 3x -> 3334 + 3333 + 3333
      installmentsCount: 3,
      firstDueIso: '2026-12-20',
    });
    expect(schedule).toHaveLength(3);
    expect(schedule.map((s) => s.valorCents)).toEqual([3334, 3333, 3333]);
    expect(schedule.reduce((s, x) => s + x.valorCents, 0)).toBe(10000);
    expect(schedule[1].vencimento).toBe('2027-01-20');

    const rateio = allocateAmountByWeights(10000, [
      { key: 'Estoque', weight: 50 },
      { key: 'Frota', weight: 30 },
      { key: 'Marketing', weight: 20 },
    ]);
    expect(rateio.reduce((s, r) => s + r.valorCents, 0)).toBe(10000);
    expect(rateio.find((r) => r.key === 'Estoque')?.valorCents).toBe(5000);
  });

  it('calcula juros e multa respeitando regra de locação sem diária', () => {
    const manualLate: ReceivableItem = {
      id: 'rec-t1',
      codigo: 'REC-01',
      origem: 'manual',
      clienteNome: 'Cliente Teste',
      descricao: 'Parcela avulsa',
      parcelaAtual: 1,
      totalParcelas: 1,
      vencimento: '2026-12-09', // 10 dias atraso
      valorOriginalCents: 30000, // R$ 300,00
      valorPagoCents: 0,
      jurosPercentMes: 3, // 3% ao mês -> 1% em 10 dias = R$ 3,00 (300)
      multaPercent: 2, // 2% multa = R$ 6,00 (600)
      manual: true,
    };
    const compManual = computeReceivableState(manualLate, '2026-12-19', DEFAULT_RENTAL_RULES);
    expect(compManual.diasAtraso).toBe(10);
    expect(compManual.multaCents).toBe(600);
    expect(compManual.jurosCents).toBe(300);
    expect(compManual.valorAtualizadoCents).toBe(30900);
    expect(compManual.status).toBe('atrasado');

    // Para locação, respeita computeLateFeeCents (teto e valor único conforme regra do Prompt 4)
    const rentalLate: ReceivableItem = {
      ...manualLate,
      id: 'rec-t2',
      origem: 'locacao_saldo',
      jurosPercentMes: 0,
    };
    const compRental = computeReceivableState(rentalLate, '2026-12-19', {
      ...DEFAULT_RENTAL_RULES,
      atrasoTipo: 'valor_unico',
      atrasoValorCentavos: 5000,
      atrasoTetoPercent: 30,
    });
    expect(compRental.multaCents).toBe(5000);
    expect(compRental.saldoAbertoCents).toBe(35000);
  });

  it('sincroniza baixa de sinal/saldo com o contrato de locação e cria recorrência ao pagar despesa', () => {
    const rentalsBefore = useRentalsStore.getState().rentals;
    const targetRental = rentalsBefore.find((r) => r.saldoCents > 0)!;
    const finance = useFinanceStore.getState();

    const allRecs = buildAllReceivables({
      rentals: rentalsBefore,
      addendums: [],
      sales: [],
      manualReceivables: finance.manualReceivables,
      linkedOverrides: finance.linkedOverrides,
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-19',
    });

    const saldoRec = allRecs.find(
      (r) => r.rentalId === targetRental.id && r.origem === 'locacao_saldo'
    )!;
    expect(saldoRec.saldoAbertoCents).toBeGreaterThan(0);

    finance.receiveReceivable({
      receivable: saldoRec,
      valorCents: saldoRec.saldoAbertoCents,
      metodo: 'pix',
      contaId: 'acc-banco',
      dataPagamento: '2026-12-19',
      actorName: 'Admin ZiNC',
    });

    const updatedRental = useRentalsStore
      .getState()
      .rentals.find((r) => r.id === targetRental.id)!;
    expect(updatedRental.valorPagoCents).toBeGreaterThan(targetRental.valorPagoCents);

    // Pagar despesa mensal gera automaticamente a parcela do mês seguinte
    const monthlyPayable = useFinanceStore
      .getState()
      .payables.find((p) => p.recorrencia === 'mensal' && p.valorPagoCents === 0)!;
    const countBefore = useFinanceStore.getState().payables.length;

    useFinanceStore.getState().payPayable({
      payableId: monthlyPayable.id,
      valorCents: monthlyPayable.valorCents,
      metodo: 'pix',
      contaId: 'acc-banco',
      dataPagamento: '2026-12-19',
      actorName: 'Admin ZiNC',
    });

    expect(useFinanceStore.getState().payables.length).toBe(countBefore + 1);
  });

  it('gera fluxo de caixa, DRE mensal, comissões e importa extrato CSV/OFX', () => {
    const fin = useFinanceStore.getState();
    const recs = buildAllReceivables({
      rentals: useRentalsStore.getState().rentals,
      addendums: [],
      sales: usePdvStore.getState().sales,
      manualReceivables: fin.manualReceivables,
      linkedOverrides: fin.linkedOverrides,
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-19',
    });
    const pays = buildAllPayables(fin.payables, '2026-12-19');

    const flow = buildCashFlowSeries({
      receivables: recs,
      payables: pays,
      accounts: fin.accounts,
      accountFilterId: 'todas',
      granularity: 'mes',
      todayIso: '2026-12-19',
    });
    expect(flow.length).toBeGreaterThan(0);

    const commissions = computeSellerCommissions({
      monthPrefix: '2026-12',
      users: useAccessStore.getState().users,
      sales: usePdvStore.getState().sales,
      rentals: useRentalsStore.getState().rentals,
      paidCommissions: fin.paidCommissions,
    });
    const dre = computeMonthlyDre({
      monthPrefix: '2026-12',
      receivables: recs,
      payables: pays,
      commissionsCents: commissions.reduce((s, c) => s + c.comissaoCents, 0),
    });
    expect(dre.receitaBrutaCents).toBeGreaterThanOrEqual(0);
    expect(dre.resultadoLiquidoCents).toBe(
      dre.receitaLiquidaCents -
        dre.custosOperacionaisCents -
        dre.despesasAdministrativasCents -
        dre.comissoesCents
    );

    const csvParsed = parseStatementFileText(
      'data;descricao;valor\n19/12/2026;PIX Mariana Souza;850,00\n19/12/2026;Posto Combustivel;-240,50'
    );
    expect(csvParsed).toHaveLength(2);
    expect(csvParsed[0].valorCents).toBe(85000);
    expect(csvParsed[1].valorCents).toBe(-24050);

    const ofxParsed = parseStatementFileText(
      '<OFX><STMTTRN><DTPOSTED>20261219<TRNAMT>420.00<MEMO>PIX Sinal</STMTTRN></OFX>'
    );
    expect(ofxParsed).toHaveLength(1);
    expect(ofxParsed[0].valorCents).toBe(42000);
  });

  it('normaliza datas no formato brasileiro DD/MM/AAAA em aditivos e recebíveis sem quebrar (ERR-2026-0001)', () => {
    const fin = useFinanceStore.getState();
    const recs = buildAllReceivables({
      rentals: useRentalsStore.getState().rentals,
      addendums: [
        {
          id: 'adt-br-1',
          numero: 'ADT-2026-0099',
          rentalId: 'loc-148',
          rentalNumero: 'LOC-2026-0148',
          clienteNome: 'Grupo Horizon Corporativo',
          versaoContrato: 2,
          tipo: 'acrescentar_item',
          descricao: 'Cadeiras extras',
          diferencaCents: 14000,
          assinado: true,
          criadoEm: '20/12/2026 01:05',
          criadoPor: 'Admin',
        },
      ],
      sales: [],
      manualReceivables: [
        {
          id: 'rec-br-1',
          codigo: 'REC-BR-01',
          origem: 'manual',
          clienteNome: 'Cliente BR',
          descricao: 'Teste formato BR',
          parcelaAtual: 1,
          totalParcelas: 1,
          vencimento: '20/12/2026',
          valorOriginalCents: 5000,
          valorPagoCents: 0,
          jurosPercentMes: 0,
          multaPercent: 0,
          manual: true,
        },
      ],
      linkedOverrides: fin.linkedOverrides,
      rentalRules: DEFAULT_RENTAL_RULES,
      todayIso: '2026-12-20',
    });

    const adtRec = recs.find((r) => r.codigo === 'ADT-2026-0099');
    const brRec = recs.find((r) => r.codigo === 'REC-BR-01');
    expect(adtRec?.vencimento).toBe('2026-12-20');
    expect(adtRec?.status).toBe('vence_hoje');
    expect(brRec?.vencimento).toBe('2026-12-20');
  });
});
