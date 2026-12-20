import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG_ITEMS } from '../src/modules/catalogo/defaults';
import { DEFAULT_RENTALS } from '../src/modules/locacao/defaults';
import {
  DEFAULT_CALC_RATIOS,
  EVENT_PRESETS,
  buildCalculatorCsv,
  buildCalculatorWhatsAppText,
  computeEventQuantities,
  resolveEventCalculation,
} from '../src/modules/calculadora/calculatorEngine';
import {
  CALCULATOR_STORAGE_KEY,
  useCalculatorStore,
} from '../src/modules/calculadora/calculatorStore';
import type { EventCalcInput } from '../src/modules/calculadora/types';

function makeInput(overrides?: Partial<EventCalcInput>): EventCalcInput {
  return {
    eventoTipo: 'casamento',
    formatoMesas: 'banquete_redondo',
    lugaresPorMesa: 8,
    convidados: 100,
    criancas: 0,
    incluirTextil: true,
    incluirLoucas: true,
    incluirBuffet: true,
    incluirBar: true,
    incluirDecoracao: true,
    margemSegurancaPercent: 10,
    dataRetirada: '2027-02-19',
    dataEvento: '2027-02-20',
    dataDevolucao: '2027-02-22',
    incluirFrete: true,
    freteCents: 18000,
    descontoPercent: 0,
    ...overrides,
  };
}

describe('Módulo Calculadora de Eventos (Prompt 24)', () => {
  it('calcula corretamente mesas, cadeiras, louças e margens para banquete redondo', () => {
    const out = computeEventQuantities(makeInput({ convidados: 100, lugaresPorMesa: 8, margemSegurancaPercent: 10 }));
    // 100 / 8 = 12,5 => 13 mesas
    expect(out.mesasConvidados).toBe(13);
    expect(out.mesasBistro).toBe(0);

    const chairs = out.lines.find((l) => l.key === 'cadeiras_adulto');
    expect(chairs?.quantidadeBase).toBe(100);
    expect(chairs?.quantidadeSugerida).toBe(105); // +5% margem de cadeiras

    const towels = out.lines.find((l) => l.key === 'toalhas_mesa');
    expect(towels?.quantidadeSugerida).toBe(14); // 13 + 1 reserva

    const glasses = out.lines.find((l) => l.key === 'tacas');
    expect(glasses?.quantidadeBase).toBe(200); // 100 * 2
    expect(glasses?.quantidadeSugerida).toBe(220); // +10% quebra
  });

  it('suporta formato coquetel, misto e área infantil dedicada', () => {
    const cocktail = computeEventQuantities(
      makeInput({ formatoMesas: 'coquetel', convidados: 60, criancas: 12 })
    );
    expect(cocktail.mesasConvidados).toBe(0);
    expect(cocktail.mesasBistro).toBe(10); // 60 / 6
    expect(cocktail.lines.some((l) => l.key === 'mesas_infantil')).toBe(true);
    expect(cocktail.lines.find((l) => l.key === 'mesas_infantil')?.quantidadeSugerida).toBe(2);

    const mixed = computeEventQuantities(makeInput({ formatoMesas: 'misto', convidados: 80 }));
    expect(mixed.mesasConvidados).toBeGreaterThan(0);
    expect(mixed.mesasBistro).toBeGreaterThan(0);
  });

  it('tolera entradas zeradas, negativas ou NaN sem lançar erro', () => {
    const empty = computeEventQuantities(makeInput({ convidados: 0, criancas: 0 }));
    expect(empty.lines).toHaveLength(0);
    expect(empty.mesasConvidados).toBe(0);

    const weird = computeEventQuantities(
      makeInput({ convidados: NaN, criancas: -5, margemSegurancaPercent: 999 })
    );
    expect(weird.lines).toHaveLength(0);
  });

  it('vincula produtos reais do catálogo, calcula totais e checa disponibilidade nas datas', () => {
    const res = resolveEventCalculation({
      input: makeInput({ convidados: 40, descontoPercent: 10, freteCents: 20000 }),
      ratios: DEFAULT_CALC_RATIOS,
      catalog: DEFAULT_CATALOG_ITEMS,
      rentals: DEFAULT_RENTALS,
      maintenanceOrders: [],
      thirdPartyItems: [],
      todayIso: '2026-12-20',
    });

    expect(res.lines.length).toBeGreaterThan(0);
    expect(res.lines.some((l) => l.productId !== null)).toBe(true);
    expect(res.summary.totalPecas).toBeGreaterThan(0);
    expect(res.summary.freteCents).toBe(20000);
    expect(res.summary.descontoCents).toBe(Math.round(res.summary.subtotalCents * 0.1));
    expect(res.summary.totalCents).toBe(
      res.summary.subtotalCents + res.summary.freteCents - res.summary.descontoCents
    );
    expect(res.summary.sinalCents).toBe(
      Math.round(res.summary.totalCents * (DEFAULT_CALC_RATIOS.sinalPercentPadrao / 100))
    );
  });

  it('respeita overrides manuais de quantidade e gera CSV seguro contra formula injection e texto WhatsApp', () => {
    const customInput = makeInput({ convidados: 30, eventoTipo: '15anos' });
    const res = resolveEventCalculation({
      input: customInput,
      catalog: [
        {
          ...DEFAULT_CATALOG_ITEMS[0],
          nome: '=Cadeira Tiffany Branca',
          tags: ['cadeira', 'tiffany'],
        },
      ],
      rentals: [],
      maintenanceOrders: [],
      thirdPartyItems: [],
      overridesQty: { cadeiras_adulto: 42 },
      todayIso: '2026-12-20',
    });

    const chairs = res.lines.find((l) => l.key === 'cadeiras_adulto');
    expect(chairs?.quantidadeFinal).toBe(42);

    const csv = buildCalculatorCsv(res);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=Cadeira Tiffany Branca");

    const waText = buildCalculatorWhatsAppText(res, 'ZiNC Decor & Festas');
    expect(waText).toContain(EVENT_PRESETS['15anos'].label);
    expect(waText).toContain('Estimativa inicial sujeita a confirmação');
  });

  it('persiste simulações salvas e fórmulas customizadas no localStorage', () => {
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
      useCalculatorStore.getState().updateRatios({ tacasPorConvidado: 3 });
      const saved = useCalculatorStore.getState().saveSimulation({
        titulo: 'Casamento Teste',
        clienteNome: 'Cliente Teste',
        input: makeInput(),
        overridesQty: { cadeiras_adulto: 110 },
        overridesProductId: {},
        totalEstimadoCents: 450000,
        totalPecas: 520,
      });

      const persisted = JSON.parse(storeMap.get(CALCULATOR_STORAGE_KEY) || '{}');
      expect(persisted.ratios.tacasPorConvidado).toBe(3);
      expect(persisted.saved[0].id).toBe(saved.id);

      useCalculatorStore.getState().deleteSimulation(saved.id);
      useCalculatorStore.getState().resetRatios();
      expect(useCalculatorStore.getState().ratios.tacasPorConvidado).toBe(
        DEFAULT_CALC_RATIOS.tacasPorConvidado
      );
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
