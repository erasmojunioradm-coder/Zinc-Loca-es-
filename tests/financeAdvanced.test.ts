import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_INFO } from '../src/modules/acesso/defaults';
import {
  buildAgingCsv,
  buildAgingReport,
  buildCollectionWhatsAppMessage,
  buildExecutiveFinanceHtml,
  buildHorizonForecast,
  buildRecurringPayableCandidates,
  computeMonthlyGoalProgress,
} from '../src/modules/financeiro/financeAdvancedEngine';
import {
  FINANCE_GOALS_STORAGE_KEY,
  useFinanceGoalsStore,
} from '../src/modules/financeiro/financeGoalsStore';
import type {
  ComputedPayable,
  ComputedReceivable,
  FinancialAccount,
  PayableItem,
} from '../src/modules/financeiro/types';

function makeReceivable(patch: Partial<ComputedReceivable>): ComputedReceivable {
  return {
    id: patch.id ?? 'rec-1',
    codigo: patch.codigo ?? 'LOC-01',
    origem: patch.origem ?? 'locacao_saldo',
    clienteNome: patch.clienteNome ?? 'Cliente A',
    clienteTelefone: patch.clienteTelefone ?? '(11) 98888-7777',
    descricao: patch.descricao ?? 'Saldo locação',
    parcelaAtual: 1,
    totalParcelas: 1,
    vencimento: patch.vencimento ?? '2026-12-20',
    valorOriginalCents: patch.valorOriginalCents ?? 100000,
    valorPagoCents: patch.valorPagoCents ?? 0,
    jurosPercentMes: 2,
    multaPercent: 2,
    manual: false,
    diasAtraso: patch.diasAtraso ?? 0,
    jurosCents: patch.jurosCents ?? 0,
    multaCents: patch.multaCents ?? 0,
    saldoAbertoCents: patch.saldoAbertoCents ?? 100000,
    valorAtualizadoCents: patch.valorAtualizadoCents ?? 100000,
    status: patch.status ?? 'a_vencer',
    contaId: patch.contaId ?? 'acc-banco',
    dataPagamento: patch.dataPagamento,
  };
}

function makePayable(patch: Partial<ComputedPayable>): ComputedPayable {
  return {
    id: patch.id ?? 'pay-1',
    codigo: patch.codigo ?? 'PAG-01',
    descricao: patch.descricao ?? 'Aluguel',
    categoria: patch.categoria ?? 'Aluguel',
    centroCusto: patch.centroCusto ?? 'Administrativo',
    vencimento: patch.vencimento ?? '2026-12-25',
    valorCents: patch.valorCents ?? 50000,
    valorPagoCents: patch.valorPagoCents ?? 0,
    recorrencia: patch.recorrencia ?? 'mensal',
    diasAtraso: patch.diasAtraso ?? 0,
    saldoAbertoCents: patch.saldoAbertoCents ?? 50000,
    status: patch.status ?? 'a_vencer',
    contaId: patch.contaId ?? 'acc-banco',
  };
}

describe('Financeiro Avançado — Metas, Previsão 90d & Inadimplência (Prompt 28)', () => {
  it('calcula progresso da meta mensal, projeção e ritmo diário necessário', () => {
    const recs: ComputedReceivable[] = [
      makeReceivable({
        id: 'r-pago',
        status: 'pago',
        valorOriginalCents: 600000,
        valorPagoCents: 600000,
        saldoAbertoCents: 0,
        dataPagamento: '2026-12-05',
      }),
      makeReceivable({
        id: 'r-aberto',
        status: 'a_vencer',
        vencimento: '2026-12-28',
        saldoAbertoCents: 200000,
      }),
      makeReceivable({
        id: 'r-estornado',
        status: 'estornado',
        valorPagoCents: 500000,
        saldoAbertoCents: 0,
        dataPagamento: '2026-12-10',
      }),
    ];

    const goal = computeMonthlyGoalProgress({
      monthPrefix: '2026-12',
      metaCents: 1000000,
      receivables: recs,
      todayIso: '2026-12-20',
    });

    expect(goal.realizadoCents).toBe(600000);
    expect(goal.previstoAbertoCents).toBe(200000);
    expect(goal.projecaoTotalCents).toBe(800000);
    expect(goal.atingimentoPercent).toBe(60);
    expect(goal.projecaoPercent).toBe(80);
    expect(goal.faltaCents).toBe(400000);
    expect(goal.diasRestantes).toBe(12); // 20..31 inclusive
    expect(goal.ritmoDiarioNecessarioCents).toBe(Math.ceil(400000 / 12));
    expect(goal.status).toBe('atencao');
  });

  it('distribui títulos atrasados nas 4 faixas de aging e calcula taxa de inadimplência', () => {
    const recs: ComputedReceivable[] = [
      makeReceivable({ id: 'r1', status: 'atrasado', diasAtraso: 3, saldoAbertoCents: 100000 }),
      makeReceivable({ id: 'r2', status: 'atrasado', diasAtraso: 10, saldoAbertoCents: 200000 }),
      makeReceivable({ id: 'r3', status: 'atrasado', diasAtraso: 25, saldoAbertoCents: 300000 }),
      makeReceivable({ id: 'r4', status: 'atrasado', diasAtraso: 45, saldoAbertoCents: 400000 }),
      makeReceivable({ id: 'r5', status: 'vence_hoje', diasAtraso: 0, saldoAbertoCents: 250000 }),
      makeReceivable({ id: 'r6', status: 'a_vencer', diasAtraso: 0, saldoAbertoCents: 750000 }),
    ];

    const aging = buildAgingReport(recs);
    expect(aging.overdueCount).toBe(4);
    expect(aging.totalOverdueCents).toBe(1000000);
    expect(aging.dueTodayCount).toBe(1);
    expect(aging.dueTodayCents).toBe(250000);
    expect(aging.totalOpenCents).toBe(2000000);
    expect(aging.delinquencyRatePercent).toBe(50);
    expect(aging.buckets.map((b) => b.totalCents)).toEqual([100000, 200000, 300000, 400000]);
  });

  it('projeta saldo acumulado para 30, 60 e 90 dias corretamente', () => {
    const accounts: FinancialAccount[] = [
      { id: 'acc-banco', nome: 'Banco', tipo: 'banco', saldoInicialCents: 500000, ativo: true },
    ];
    const recs: ComputedReceivable[] = [
      makeReceivable({ id: 'r-paid', status: 'pago', valorPagoCents: 100000, saldoAbertoCents: 0 }),
      makeReceivable({ id: 'r-30', vencimento: '2026-12-30', saldoAbertoCents: 300000 }),
      makeReceivable({ id: 'r-60', vencimento: '2027-02-01', saldoAbertoCents: 200000 }),
      makeReceivable({ id: 'r-90', vencimento: '2027-03-10', saldoAbertoCents: 400000 }),
    ];
    const pays: ComputedPayable[] = [
      makePayable({ id: 'p-30', vencimento: '2027-01-05', saldoAbertoCents: 150000 }),
      makePayable({ id: 'p-60', vencimento: '2027-02-10', saldoAbertoCents: 50000 }),
    ];

    const rows = buildHorizonForecast({
      receivables: recs,
      payables: pays,
      accounts,
      todayIso: '2026-12-20',
    });

    // Saldo atual = 500k + 100k = 600k
    expect(rows[0].saldoAcumuladoCents).toBe(750000); // +300k -150k
    expect(rows[1].saldoAcumuladoCents).toBe(900000); // +200k -50k
    expect(rows[2].saldoAcumuladoCents).toBe(1300000); // +400k -0
  });

  it('detecta despesas recorrentes pendentes sem duplicar lançamentos existentes', () => {
    const payables: PayableItem[] = [
      makePayable({ id: 'p1', descricao: 'Aluguel Galpão', vencimento: '2026-12-10', recorrencia: 'mensal' }),
      makePayable({ id: 'p2', descricao: 'Limpeza', vencimento: '2026-12-15', recorrencia: 'semanal' }),
      makePayable({ id: 'p3', descricao: 'Limpeza', vencimento: '2026-12-22', recorrencia: 'semanal' }),
      makePayable({ id: 'p4', descricao: 'Compra Única', vencimento: '2026-12-12', recorrencia: 'unica' }),
    ];

    const candidates = buildRecurringPayableCandidates(payables, '2027-01');
    expect(candidates.length).toBe(2);
    expect(candidates.some((c) => c.sourcePayable.descricao === 'Aluguel Galpão' && c.nextDueDate === '2027-01-10')).toBe(true);
    expect(candidates.some((c) => c.sourcePayable.descricao === 'Limpeza' && c.nextDueDate === '2026-12-29')).toBe(true);
  });

  it('neutraliza CSV Injection, escapa XSS no HTML executivo e ajusta tom de cobrança WhatsApp', () => {
    const evilRec = makeReceivable({
      codigo: '=CMD|calc',
      clienteNome: 'Maria <script>alert(1)</script>',
      status: 'atrasado',
      diasAtraso: 12,
      saldoAbertoCents: 150000,
    });

    const csv = buildAgingCsv([evilRec]);
    expect(csv).toContain("'=CMD|calc");
    expect(csv).toContain('Maria <script>alert(1)</script>');

    const msgHoje = buildCollectionWhatsAppMessage({
      receivable: makeReceivable({ diasAtraso: 0, status: 'vence_hoje' }),
      company: { ...DEFAULT_COMPANY_INFO, chavePix: 'pix@zinc.com.br' },
    });
    expect(msgHoje).toContain('vence hoje');
    expect(msgHoje).toContain('pix@zinc.com.br');

    const msgAtraso = buildCollectionWhatsAppMessage({
      receivable: evilRec,
      company: DEFAULT_COMPANY_INFO,
    });
    expect(msgAtraso).toContain('12 dias em atraso');

    const goal = computeMonthlyGoalProgress({
      monthPrefix: '2026-12',
      metaCents: 1000000,
      receivables: [evilRec],
      todayIso: '2026-12-20',
    });
    const aging = buildAgingReport([evilRec]);
    const html = buildExecutiveFinanceHtml({
      company: { ...DEFAULT_COMPANY_INFO, nomeFantasia: 'ZiNC <img src=x onerror=alert(9)>' },
      monthPrefix: '2026-12',
      goal,
      aging,
      horizons: [],
    });

    expect(html).not.toContain('<img src=x onerror=alert(9)>');
    expect(html).toContain('&lt;img src=x onerror=alert(9)&gt;');
  });

  it('persiste metas mensais e registro de cobranças enviadas no localStorage', () => {
    const storeMap = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => storeMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storeMap.set(k, v);
        },
        removeItem: (k: string) => {
          storeMap.delete(k);
        },
        clear: () => {
          storeMap.clear();
        },
        key: (i: number) => Array.from(storeMap.keys())[i] ?? null,
        get length() {
          return storeMap.size;
        },
      },
    });

    try {
      const store = useFinanceGoalsStore.getState();
      store.setMonthlyGoalCents('2026-12', 4500000);
      store.markCollectionSent('rec-test', '2026-12-20', 'Enviado às 10h');

      const persisted = JSON.parse(storeMap.get(FINANCE_GOALS_STORAGE_KEY) || '{}');
      expect(persisted.monthlyGoalCentsByMonth['2026-12']).toBe(4500000);
      expect(persisted.collectionLogs['rec-test'].sentAtIso).toBe('2026-12-20');

      store.clearCollectionLog('rec-test');
      const afterClear = JSON.parse(storeMap.get(FINANCE_GOALS_STORAGE_KEY) || '{}');
      expect(afterClear.collectionLogs['rec-test']).toBeUndefined();
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
