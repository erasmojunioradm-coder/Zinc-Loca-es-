import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_INFO } from '../src/modules/acesso/defaults';
import { DEFAULT_CUSTOMERS } from '../src/modules/clientes/defaults';
import { DEFAULT_RENTALS } from '../src/modules/locacao/defaults';
import {
  DEFAULT_LOYALTY_RULES,
  buildLoyaltyCsv,
  buildLoyaltyReportHtml,
  buildNpsWhatsAppMessage,
  buildReactivationWhatsAppMessage,
  computeCustomerLoyaltyBalances,
  computeNpsSummary,
  findInactiveCustomersForReactivation,
  findPostEventPendingSurveys,
  validateCouponForRental,
} from '../src/modules/fidelizacao/loyaltyEngine';
import { LOYALTY_STORAGE_KEY, useLoyaltyStore } from '../src/modules/fidelizacao/loyaltyStore';

describe('Módulo Pós-Evento, NPS & Fidelização (Prompt 30)', () => {
  it('calcula NPS Score e nota média corretamente com promotores, neutros e detratores', () => {
    const summary = computeNpsSummary([
      { id: '1', rentalId: 'r1', rentalNumero: 'L1', clienteId: 'c1', clienteNome: 'A', clienteTelefone: '', dataEnvio: '2026-12-01', nota: 10, comentario: '' },
      { id: '2', rentalId: 'r2', rentalNumero: 'L2', clienteId: 'c2', clienteNome: 'B', clienteTelefone: '', dataEnvio: '2026-12-02', nota: 9, comentario: '' },
      { id: '3', rentalId: 'r3', rentalNumero: 'L3', clienteId: 'c3', clienteNome: 'C', clienteTelefone: '', dataEnvio: '2026-12-03', nota: 8, comentario: '' },
      { id: '4', rentalId: 'r4', rentalNumero: 'L4', clienteId: 'c4', clienteNome: 'D', clienteTelefone: '', dataEnvio: '2026-12-04', nota: 5, comentario: '' },
      { id: '5', rentalId: 'r5', rentalNumero: 'L5', clienteId: 'c5', clienteNome: 'E', clienteTelefone: '', dataEnvio: '2026-12-05', comentario: '' }, // sem resposta
    ]);

    expect(summary.totalSent).toBe(5);
    expect(summary.totalAnswered).toBe(4);
    expect(summary.promoters).toBe(2);
    expect(summary.passives).toBe(1);
    expect(summary.detractors).toBe(1);
    expect(summary.npsScore).toBe(25); // (2 - 1) / 4 * 100
    expect(summary.averageRating).toBe(8);
  });

  it('calcula saldo de cashback, níveis VIP e exclui clientes anonimizados (LGPD)', () => {
    const baseCustomer = DEFAULT_CUSTOMERS[0];
    const customers = [
      { ...baseCustomer, id: 'cli-ok', nome: 'Mariana', totalGastoCents: 800000, anonimizado: false },
      { ...baseCustomer, id: 'cli-lgpd', nome: 'Anonimizado', totalGastoCents: 1000000, anonimizado: true },
    ];
    const baseRental = DEFAULT_RENTALS[0];
    const rentals = [
      { ...baseRental, id: 'r1', clienteId: 'cli-ok', status: 'finalizada' as const, totalCents: 100000 }, // 3% = 3000
      { ...baseRental, id: 'r2', clienteId: 'cli-ok', status: 'confirmada' as const, totalCents: 200000 }, // ainda não elegível
    ];
    const adjustments = [
      { id: 'a1', clienteId: 'cli-ok', data: '2026-12-10', tipo: 'indicacao' as const, valorCents: 5000, motivo: 'Indicação' },
      { id: 'a2', clienteId: 'cli-ok', data: '2026-12-11', tipo: 'resgate' as const, valorCents: 2000, motivo: 'Desconto' },
    ];

    const balances = computeCustomerLoyaltyBalances({
      customers,
      rentals,
      adjustments,
      rules: DEFAULT_LOYALTY_RULES,
    });

    expect(balances.length).toBe(1);
    expect(balances[0].clienteId).toBe('cli-ok');
    expect(balances[0].cashbackGeradoCents).toBe(3000);
    expect(balances[0].saldoDisponivelCents).toBe(6000); // 3000 + 5000 - 2000
    expect(balances[0].nivel).toBe('Ouro');
  });

  it('identifica pesquisas pendentes, clientes inativos e valida regras de cupom', () => {
    const baseCust = DEFAULT_CUSTOMERS[0];
    const customers = [
      { ...baseCust, id: 'c-inativo', ultimaLocacaoData: '2026-08-01', anonimizado: false },
      { ...baseCust, id: 'c-ativo', ultimaLocacaoData: '2026-12-10', anonimizado: false },
      { ...baseCust, id: 'c-anon', ultimaLocacaoData: '2025-01-01', anonimizado: true },
    ];

    const inactives = findInactiveCustomersForReactivation({
      customers,
      thresholdDays: 90,
      todayIso: '2026-12-20',
    });
    expect(inactives.map((i) => i.customer.id)).toEqual(['c-inativo']);

    const pending = findPostEventPendingSurveys({
      rentals: [
        { ...DEFAULT_RENTALS[0], id: 'r-done', clienteId: 'c-ativo', status: 'devolvida' },
        { ...DEFAULT_RENTALS[0], id: 'r-anon', clienteId: 'c-anon', status: 'finalizada' },
      ],
      surveys: [],
      customers,
    });
    expect(pending.map((r) => r.id)).toEqual(['r-done']);

    const okPct = validateCouponForRental({
      coupon: {
        id: '1',
        codigo: 'VIP10',
        descricao: '',
        tipo: 'percentual',
        valor: 10,
        valorMinimoCents: 30000,
        limiteUsos: 5,
        usosRealizados: 2,
        validade: '2027-01-01',
        ativo: true,
      },
      rentalSubtotalCents: 50000,
      todayIso: '2026-12-20',
    });
    expect(okPct.valid).toBe(true);
    expect(okPct.discountCents).toBe(5000);

    const expired = validateCouponForRental({
      coupon: {
        id: '2',
        codigo: 'OLD',
        descricao: '',
        tipo: 'valor_fixo',
        valor: 5000,
        valorMinimoCents: 0,
        limiteUsos: 0,
        usosRealizados: 0,
        validade: '2026-01-01',
        ativo: true,
      },
      rentalSubtotalCents: 50000,
      todayIso: '2026-12-20',
    });
    expect(expired.valid).toBe(false);
  });

  it('neutraliza CSV Injection, escapa XSS no HTML e gera mensagens WhatsApp', () => {
    const html = buildLoyaltyReportHtml({
      company: { ...DEFAULT_COMPANY_INFO, nomeFantasia: 'ZiNC <script>alert(1)</script>' },
      nps: computeNpsSummary([]),
      balances: [
        {
          clienteId: 'c1',
          clienteNome: '=CMD|calc',
          clienteTelefone: '',
          totalGastoElegivelCents: 100000,
          cashbackGeradoCents: 3000,
          ajustesCreditosCents: 0,
          resgatesCents: 0,
          saldoDisponivelCents: 3000,
          locacoesElegiveis: 1,
          nivel: 'Bronze',
        },
      ],
      todayIso: '2026-12-20',
    });

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    const csv = buildLoyaltyCsv([
      {
        clienteId: 'c1',
        clienteNome: '=CMD|calc',
        clienteTelefone: '',
        totalGastoElegivelCents: 100000,
        cashbackGeradoCents: 3000,
        ajustesCreditosCents: 0,
        resgatesCents: 0,
        saldoDisponivelCents: 3000,
        locacoesElegiveis: 1,
        nivel: 'Bronze',
      },
    ]);
    expect(csv).toContain("'=CMD|calc");

    expect(
      buildNpsWhatsAppMessage({ rental: DEFAULT_RENTALS[0], company: DEFAULT_COMPANY_INFO })
    ).toContain('0 a 10');

    expect(
      buildReactivationWhatsAppMessage({
        customer: DEFAULT_CUSTOMERS[0],
        balanceCents: 5000,
        company: DEFAULT_COMPANY_INFO,
        couponCode: 'RETORNO50',
      })
    ).toContain('RETORNO50');
  });

  it('persiste pesquisas, respostas, ajustes e cupons em locadecora_fidelizacao_v1', () => {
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
      useLoyaltyStore.setState({
        rules: { ...DEFAULT_LOYALTY_RULES },
        surveys: [],
        adjustments: [],
        coupons: [],
      });

      const store = useLoyaltyStore.getState();
      store.recordSurveySent({
        rentalId: 'r-test',
        rentalNumero: 'LOC-999',
        clienteId: 'cli-1',
        clienteNome: 'Paula',
        clienteTelefone: '(11) 99999-0000',
      });
      const surveyId = useLoyaltyStore.getState().surveys[0].id;
      useLoyaltyStore.getState().saveSurveyResponse(surveyId, 10, 'Perfeito!');
      useLoyaltyStore.getState().addCoupon({
        codigo: 'noiva 10',
        descricao: 'Especial noivas',
        tipo: 'percentual',
        valor: 10,
        valorMinimoCents: 50000,
        limiteUsos: 0,
        validade: '2027-12-31',
        ativo: true,
      });

      const persisted = JSON.parse(storeMap.get(LOYALTY_STORAGE_KEY) || '{}');
      expect(persisted.surveys[0].nota).toBe(10);
      expect(persisted.surveys[0].comentario).toBe('Perfeito!');
      expect(persisted.coupons[0].codigo).toBe('NOIVA10');
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
