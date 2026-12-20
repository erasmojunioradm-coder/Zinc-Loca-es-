import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRICING_CONFIG,
  buildPricingCsv,
  calculateEventPricing,
  classifyMarginHealth,
} from '../src/modules/precificacao/pricingEngine';
import {
  PRICING_STORAGE_KEY,
  usePricingStore,
} from '../src/modules/precificacao/pricingStore';
import type { PricingInput } from '../src/modules/precificacao/types';
import { canAccessRoute, DEFAULT_ROLES } from '../src/modules/acesso/defaults';

function makeInput(overrides?: Partial<PricingInput>): PricingInput {
  return {
    origemTipo: 'manual',
    titulo: 'Casamento Teste',
    receitaBrutaCents: 400000, // R$ 4.000,00
    freteCobradoCents: 0,
    valorReposicaoTotalCents: 1000000, // R$ 10.000,00
    descontoPercent: 0,
    distanciaIdaVoltaKm: 20,
    custoFreteRealCents: 10000, // R$ 100,00
    custoEquipeCents: 20000, // R$ 200,00
    custoLavanderiaCents: 15000, // R$ 150,00
    outrosCustosCents: 0,
    impostoPercent: 6,
    comissaoPercent: 5,
    depreciacaoPercent: 2, // 2% de 10.000 = R$ 200,00
    formaPagamento: 'pix',
    taxaPagamentoPercent: 0,
    margemAlvoPercent: 35,
    ...overrides,
  };
}

describe('Módulo Lucro & Precificação (Prompt 26)', () => {
  it('calcula custos diretos, lucro líquido, margem e ponto de equilíbrio em centavos exatos', () => {
    const res = calculateEventPricing(makeInput());
    expect(res.receitaLiquidaCents).toBe(400000);
    // Fixos: frete(10000) + equipe(20000) + lavanderia(15000) + deprec(20000) = 65000
    expect(res.custosFixosEventoCents).toBe(65000);
    // Variáveis: imposto(6%=24000) + comissao(5%=20000) + taxa(0) = 44000
    expect(res.impostoCents).toBe(24000);
    expect(res.comissaoCents).toBe(20000);
    expect(res.taxaPagamentoCents).toBe(0);
    expect(res.custoTotalCents).toBe(109000);
    expect(res.lucroLiquidoCents).toBe(291000);
    expect(res.margemLiquidaPercent).toBe(72.8);
    expect(res.health).toBe('saudavel');
    expect(res.pontoEquilibrioCents).toBeGreaterThan(65000);
    expect(res.precoSugeridoCents).toBeGreaterThan(res.pontoEquilibrioCents);
    expect(res.descontoMaximoSeguroPercent).toBeGreaterThan(0);
  });

  it('calcula frete real automático por km quando custoFreteRealCents é zero', () => {
    const res = calculateEventPricing(makeInput({ custoFreteRealCents: 0, distanciaIdaVoltaKm: 50 }));
    const freteItem = res.breakdown.find((b) => b.key === 'frete');
    expect(freteItem?.valorCents).toBe(50 * DEFAULT_PRICING_CONFIG.custoKmCents);
  });

  it('compara lucro entre Pix e Cartão 6x e classifica risco corretamente', () => {
    const res = calculateEventPricing(makeInput({ receitaBrutaCents: 100000 }));
    const pix = res.paymentComparison.find((p) => p.planId === 'pix');
    const c6x = res.paymentComparison.find((p) => p.planId === 'credito_6x');
    expect(pix && c6x).toBeTruthy();
    expect(pix!.lucroCents).toBeGreaterThan(c6x!.lucroCents);

    expect(classifyMarginHealth(40)).toBe('saudavel');
    expect(classifyMarginHealth(25)).toBe('atencao');
    expect(classifyMarginHealth(10)).toBe('risco');
  });

  it('tolera entradas inválidas/NaN e gera CSV seguro contra formula injection', () => {
    const res = calculateEventPricing(
      makeInput({
        titulo: '=MALICIOSO',
        receitaBrutaCents: NaN,
        descontoPercent: 999,
      })
    );
    expect(res.receitaBrutaCents).toBe(0);
    expect(res.margemLiquidaPercent).toBe(0);

    const csv = buildPricingCsv(makeInput({ titulo: '=MALICIOSO' }), res);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=MALICIOSO");
  });

  it('restringe acesso apenas a Administrador, Gerente e Financeiro', () => {
    expect(canAccessRoute(DEFAULT_ROLES, 'admin', 'precificacao')).toBe(true);
    expect(canAccessRoute(DEFAULT_ROLES, 'gerente', 'precificacao')).toBe(true);
    expect(canAccessRoute(DEFAULT_ROLES, 'financeiro', 'precificacao')).toBe(true);
    expect(canAccessRoute(DEFAULT_ROLES, 'atendimento', 'precificacao')).toBe(false);
    expect(canAccessRoute(DEFAULT_ROLES, 'operacao', 'precificacao')).toBe(false);
    expect(canAccessRoute(DEFAULT_ROLES, 'motorista', 'precificacao')).toBe(false);
  });

  it('persiste cenários e premissas no localStorage', () => {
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
      const store = usePricingStore.getState();
      store.updateDefaults({ impostoPercent: 8.5 });
      const saved = store.saveScenario({
        titulo: 'Cenário VIP',
        input: makeInput(),
        lucroLiquidoCents: 291000,
        margemLiquidaPercent: 72.8,
      });

      const persisted = JSON.parse(storeMap.get(PRICING_STORAGE_KEY) || '{}');
      expect(persisted.defaults.impostoPercent).toBe(8.5);
      expect(persisted.scenarios[0].id).toBe(saved.id);

      store.deleteScenario(saved.id);
      store.resetDefaults();
      expect(usePricingStore.getState().defaults.impostoPercent).toBe(
        DEFAULT_PRICING_CONFIG.impostoPercent
      );
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
