import { create } from 'zustand';
import { generateId } from '../../shared/utils/codes';
import { todayLocal } from '../../shared/utils/dates';
import { DEFAULT_PRICING_CONFIG } from './pricingEngine';
import type { PricingDefaults, PricingInput, SavedPricingScenario } from './types';

export const PRICING_STORAGE_KEY = 'zinc_precificacao_v1';

interface PersistedPricingState {
  defaults: PricingDefaults;
  scenarios: SavedPricingScenario[];
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function clamp(val: unknown, fallback: number, min: number, max: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : fallback;
}

function sanitizeDefaults(raw?: Partial<PricingDefaults>): PricingDefaults {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const rawTaxas =
    src.taxasPagamento && typeof src.taxasPagamento === 'object' && !Array.isArray(src.taxasPagamento)
      ? src.taxasPagamento
      : DEFAULT_PRICING_CONFIG.taxasPagamento;
  return {
    impostoPercent: clamp(src.impostoPercent, DEFAULT_PRICING_CONFIG.impostoPercent, 0, 50),
    comissaoPercent: clamp(src.comissaoPercent, DEFAULT_PRICING_CONFIG.comissaoPercent, 0, 50),
    depreciacaoPercent: clamp(src.depreciacaoPercent, DEFAULT_PRICING_CONFIG.depreciacaoPercent, 0, 25),
    margemAlvoPercent: clamp(src.margemAlvoPercent, DEFAULT_PRICING_CONFIG.margemAlvoPercent, 0, 85),
    custoKmCents: Math.round(clamp(src.custoKmCents, DEFAULT_PRICING_CONFIG.custoKmCents, 0, 50000)),
    custoLavanderiaPercent: clamp(
      src.custoLavanderiaPercent,
      DEFAULT_PRICING_CONFIG.custoLavanderiaPercent,
      0,
      40
    ),
    custoEquipeBaseCents: Math.round(
      clamp(src.custoEquipeBaseCents, DEFAULT_PRICING_CONFIG.custoEquipeBaseCents, 0, 5_000_000)
    ),
    taxasPagamento: {
      pix: clamp(rawTaxas.pix, DEFAULT_PRICING_CONFIG.taxasPagamento.pix, 0, 30),
      dinheiro: clamp(rawTaxas.dinheiro, DEFAULT_PRICING_CONFIG.taxasPagamento.dinheiro, 0, 30),
      debito: clamp(rawTaxas.debito, DEFAULT_PRICING_CONFIG.taxasPagamento.debito, 0, 30),
      credito_1x: clamp(rawTaxas.credito_1x, DEFAULT_PRICING_CONFIG.taxasPagamento.credito_1x, 0, 30),
      credito_3x: clamp(rawTaxas.credito_3x, DEFAULT_PRICING_CONFIG.taxasPagamento.credito_3x, 0, 30),
      credito_6x: clamp(rawTaxas.credito_6x, DEFAULT_PRICING_CONFIG.taxasPagamento.credito_6x, 0, 30),
    },
  };
}

function loadState(): PersistedPricingState {
  if (!canUseStorage()) {
    return { defaults: { ...DEFAULT_PRICING_CONFIG }, scenarios: [] };
  }
  try {
    const raw = globalThis.localStorage.getItem(PRICING_STORAGE_KEY);
    if (!raw) return { defaults: { ...DEFAULT_PRICING_CONFIG }, scenarios: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedPricingState>;
    return {
      defaults: sanitizeDefaults(parsed.defaults),
      scenarios: Array.isArray(parsed.scenarios) ? parsed.scenarios : [],
    };
  } catch {
    return { defaults: { ...DEFAULT_PRICING_CONFIG }, scenarios: [] };
  }
}

function saveState(state: PersistedPricingState): void {
  if (!canUseStorage()) return;
  try {
    globalThis.localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Armazenamento cheio ou indisponível
  }
}

interface PricingStoreState extends PersistedPricingState {
  saveScenario: (payload: {
    titulo: string;
    input: PricingInput;
    lucroLiquidoCents: number;
    margemLiquidaPercent: number;
  }) => SavedPricingScenario;
  deleteScenario: (id: string) => void;
  updateDefaults: (patch: Partial<PricingDefaults>) => void;
  resetDefaults: () => void;
}

const initial = loadState();

export const usePricingStore = create<PricingStoreState>((set) => ({
  ...initial,

  saveScenario: (payload) => {
    const entry: SavedPricingScenario = {
      id: `prc-${generateId().slice(0, 8)}`,
      titulo: payload.titulo.trim() || 'Cenário de precificação',
      criadoEm: todayLocal(),
      input: { ...payload.input },
      lucroLiquidoCents: Math.round(payload.lucroLiquidoCents),
      margemLiquidaPercent: payload.margemLiquidaPercent,
    };
    set((s) => {
      const next: PersistedPricingState = {
        defaults: s.defaults,
        scenarios: [entry, ...s.scenarios].slice(0, 50),
      };
      saveState(next);
      return next;
    });
    return entry;
  },

  deleteScenario: (id) =>
    set((s) => {
      const next: PersistedPricingState = {
        defaults: s.defaults,
        scenarios: s.scenarios.filter((item) => item.id !== id),
      };
      saveState(next);
      return next;
    }),

  updateDefaults: (patch) =>
    set((s) => {
      const next: PersistedPricingState = {
        defaults: sanitizeDefaults({
          ...s.defaults,
          ...patch,
          taxasPagamento: patch.taxasPagamento
            ? { ...s.defaults.taxasPagamento, ...patch.taxasPagamento }
            : s.defaults.taxasPagamento,
        }),
        scenarios: s.scenarios,
      };
      saveState(next);
      return next;
    }),

  resetDefaults: () =>
    set((s) => {
      const next: PersistedPricingState = {
        defaults: {
          ...DEFAULT_PRICING_CONFIG,
          taxasPagamento: { ...DEFAULT_PRICING_CONFIG.taxasPagamento },
        },
        scenarios: s.scenarios,
      };
      saveState(next);
      return next;
    }),
}));
