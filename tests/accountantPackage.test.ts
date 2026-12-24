import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setHeadlessTestModeForTests } from '../src/modules/acesso/permissions';
import { useCustomersStore } from '../src/modules/clientes/customersStore';
import {
  buildAccountantPackageData,
  buildAccountantSummaryHtml,
  buildAccountantZipFiles,
  createAccountantPackageZipBytes,
} from '../src/modules/financeiro/accountantPackageEngine';
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  useAccountantStore,
} from '../src/modules/financeiro/accountantStore';
import { computePayableState, computeReceivableState } from '../src/modules/financeiro/financeCalculations';
import type { DepositRecord, PayableItem, ReceivableItem } from '../src/modules/financeiro/types';

describe('Pacote do Contador & Fechamento Mensal (Prompt 32)', () => {
  beforeEach(() => {
    setHeadlessTestModeForTests(true);
    useCustomersStore.getState().resetDemoCustomers();
    useAccountantStore.getState().resetDemoAccountant();
  });

  afterEach(() => {
    setHeadlessTestModeForTests(false);
  });

  it('consolida pacote do mês com batimento rigoroso em centavos entre faturamento, formas, clientes e DRE', () => {
    const todayIso = '2026-12-20';
    const receivables: ReceivableItem[] = [
      {
        id: 'r1',
        codigo: 'LOC-001-SIN',
        origem: 'locacao_sinal',
        clienteNome: 'Fernanda Martins',
        descricao: 'Sinal evento',
        parcelaAtual: 1,
        totalParcelas: 2,
        vencimento: '2026-12-05',
        dataPagamento: '2026-12-05',
        valorOriginalCents: 55001,
        valorPagoCents: 55001,
        jurosPercentMes: 0,
        multaPercent: 0,
        formaPagamento: 'pix',
        manual: false,
      },
      {
        id: 'r2',
        codigo: 'PDV-001',
        origem: 'pdv_fiado',
        clienteNome: '=SUM(A1:A2)',
        descricao: 'Venda PDV',
        parcelaAtual: 1,
        totalParcelas: 1,
        vencimento: '2026-12-10',
        dataPagamento: '2026-12-10',
        valorOriginalCents: 24999,
        valorPagoCents: 24999,
        jurosPercentMes: 0,
        multaPercent: 0,
        formaPagamento: 'credito',
        manual: false,
      },
    ];

    const payables: PayableItem[] = [
      {
        id: 'p1',
        codigo: 'PAG-001',
        descricao: 'Lavanderia toalhas',
        categoria: 'Manutenção',
        centroCusto: 'Estoque',
        vencimento: '2026-12-12',
        dataPagamento: '2026-12-12',
        valorCents: 18550,
        valorPagoCents: 18550,
        recorrencia: 'unica',
      },
      {
        id: 'p2',
        codigo: 'PAG-002',
        descricao: 'Aluguel galpão',
        categoria: 'Aluguel',
        centroCusto: 'Administrativo',
        vencimento: '2026-12-15',
        dataPagamento: '2026-12-15',
        valorCents: 30000,
        valorPagoCents: 30000,
        recorrencia: 'mensal',
      },
    ];

    const deposits: DepositRecord[] = [
      {
        id: 'd1',
        rentalId: 'loc-1',
        rentalNumero: 'LOC-2026-0001',
        clienteNome: 'Fernanda Martins',
        valorCents: 50000,
        dataRecebimento: '2026-12-05',
        status: 'retido_parcial',
        valorDevolvidoCents: 40000,
        valorRetidoCents: 10000,
        dataEncerramento: '2026-12-14',
        contaId: 'acc-banco',
      },
    ];

    const summary = buildAccountantPackageData({
      monthPrefix: '2026-12',
      receivables: receivables.map((r) => computeReceivableState(r, todayIso)),
      payables: payables.map((p) => computePayableState(p, todayIso)),
      deposits,
      customers: useCustomersStore.getState().customers,
      chartOfAccounts: DEFAULT_CHART_OF_ACCOUNTS,
      commissionsCents: 5000,
    });

    expect(summary.reconciled).toBe(true);
    expect(summary.dre.receitaBrutaCents).toBe(80000);
    expect(summary.totalDailyRevenueCents).toBe(80000);
    expect(summary.totalByPaymentMethodCents).toBe(80000);
    expect(summary.totalCustomerBillingCents).toBe(80000);
    expect(summary.totalExpensesCents).toBe(48550);
    expect(summary.dre.resultadoLiquidoCents).toBe(80000 - 48550 - 5000);
    expect(summary.totalRetainedDepositsCents).toBe(10000);
    expect(summary.expensesByAccount.find((e) => e.categoria === 'Manutenção')?.accountCode).toBe('4.1.03');

    const files = buildAccountantZipFiles(summary);
    expect(files.length).toBe(8);

    const customersCsv = files.find((f) => f.name.includes('04-clientes'))!.content as string;
    expect(customersCsv).toContain("'=SUM(A1:A2)");

    const html = buildAccountantSummaryHtml(summary);
    expect(html).not.toContain('<script>');

    const { zipBytes, fileNames } = createAccountantPackageZipBytes(summary);
    expect(fileNames.length).toBe(8);
    expect(zipBytes[0]).toBe(0x50); // 'P'
    expect(zipBytes[1]).toBe(0x4b); // 'K'
  });

  it('permite personalizar plano de contas por CSV, fechar mês e exigir justificativa para reabrir', () => {
    const store = useAccountantStore.getState();
    const imp = store.importChartFromCsv(
      'Manutenção;4.1.99;Lavanderia e Reparos Especiais\nAluguel;4.2.99;Locacao Imovel Galpao'
    );
    expect(imp.updated).toBe(2);
    expect(
      useAccountantStore
        .getState()
        .chartOfAccounts.find((c) => c.zincCategory === 'Manutenção')?.accountCode
    ).toBe('4.1.99');

    useAccountantStore.getState().closeMonth({
      monthPrefix: '2026-12',
      actorName: 'Erasmo',
      receitaBrutaCents: 100000,
      despesasTotaisCents: 40000,
      resultadoLiquidoCents: 60000,
    });
    expect(useAccountantStore.getState().isMonthClosed('2026-12')).toBe(true);

    const invalidReopen = useAccountantStore.getState().reopenMonth({
      monthPrefix: '2026-12',
      actorName: 'Erasmo',
      justification: 'ok',
    });
    expect(invalidReopen.ok).toBe(false);
    expect(useAccountantStore.getState().isMonthClosed('2026-12')).toBe(true);

    const validReopen = useAccountantStore.getState().reopenMonth({
      monthPrefix: '2026-12',
      actorName: 'Erasmo',
      justification: 'Inclusão de nota fiscal de fornecedor de dezembro',
    });
    expect(validReopen.ok).toBe(true);
    expect(useAccountantStore.getState().isMonthClosed('2026-12')).toBe(false);
    expect(useAccountantStore.getState().reopenHistory.length).toBe(1);
  });
});
