import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { todayLocal } from '../../shared/utils/dates';
import { DEFAULT_CALC_RATIOS } from './calculatorEngine';
import type { CalculatorRatios, EventCalcInput, SavedCalculation } from './types';

export const CALCULATOR_STORAGE_KEY = STORAGE_KEYS.calculadora;

interface PersistedCalculatorState {
  ratios: CalculatorRatios;
  saved: SavedCalculation[];
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function sanitizeRatios(raw?: Partial<CalculatorRatios>): CalculatorRatios {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const num = (val: unknown, fallback: number, min: number, max: number): number =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : fallback;

  return {
    margemLoucasPercent: num(src.margemLoucasPercent, DEFAULT_CALC_RATIOS.margemLoucasPercent, 0, 50),
    margemCadeirasPercent: num(src.margemCadeirasPercent, DEFAULT_CALC_RATIOS.margemCadeirasPercent, 0, 50),
    tacasPorConvidado: num(src.tacasPorConvidado, DEFAULT_CALC_RATIOS.tacasPorConvidado, 1, 6),
    pratosPorConvidado: num(src.pratosPorConvidado, DEFAULT_CALC_RATIOS.pratosPorConvidado, 1, 5),
    guardanaposPorConvidado: num(src.guardanaposPorConvidado, DEFAULT_CALC_RATIOS.guardanaposPorConvidado, 0.5, 4),
    convidadosPorAparador: num(src.convidadosPorAparador, DEFAULT_CALC_RATIOS.convidadosPorAparador, 20, 200),
    convidadosPorBar: num(src.convidadosPorBar, DEFAULT_CALC_RATIOS.convidadosPorBar, 30, 300),
    convidadosPorBistro: num(src.convidadosPorBistro, DEFAULT_CALC_RATIOS.convidadosPorBistro, 2, 16),
    boleirasBase: num(src.boleirasBase, DEFAULT_CALC_RATIOS.boleirasBase, 2, 30),
    sinalPercentPadrao: num(src.sinalPercentPadrao, DEFAULT_CALC_RATIOS.sinalPercentPadrao, 0, 100),
    freteBaseCents: num(src.freteBaseCents, DEFAULT_CALC_RATIOS.freteBaseCents, 0, 5_000_000),
  };
}

function loadState(): PersistedCalculatorState {
  const res = safeReadJson(CALCULATOR_STORAGE_KEY, (val): val is Partial<PersistedCalculatorState> =>
    isPlainObject(val)
  );
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      ratios: sanitizeRatios(parsed.ratios),
      saved: Array.isArray(parsed.saved) ? parsed.saved : [],
    };
  }
  return { ratios: { ...DEFAULT_CALC_RATIOS }, saved: [] };
}

function saveState(state: PersistedCalculatorState): void {
  safeWriteJson(CALCULATOR_STORAGE_KEY, state);
}

interface CalculatorStoreState extends PersistedCalculatorState {
  saveSimulation: (payload: {
    titulo: string;
    clienteNome: string;
    input: EventCalcInput;
    overridesQty: Record<string, number>;
    overridesProductId: Record<string, string>;
    totalEstimadoCents: number;
    totalPecas: number;
  }) => SavedCalculation;
  deleteSimulation: (id: string) => void;
  updateRatios: (patch: Partial<CalculatorRatios>) => void;
  resetRatios: () => void;
}

const initial = loadState();

export const useCalculatorStore = create<CalculatorStoreState>((set) => ({
  ...initial,

  saveSimulation: (payload) => {
    const entry: SavedCalculation = {
      id: `calc-${generateId().slice(0, 8)}`,
      titulo: payload.titulo.trim() || 'Simulação de evento',
      clienteNome: payload.clienteNome.trim() || 'Cliente em consulta',
      criadoEm: todayLocal(),
      input: { ...payload.input },
      overridesQty: { ...payload.overridesQty },
      overridesProductId: { ...payload.overridesProductId },
      totalEstimadoCents: Math.max(0, Math.round(payload.totalEstimadoCents)),
      totalPecas: Math.max(0, Math.floor(payload.totalPecas)),
    };
    set((s) => {
      const next: PersistedCalculatorState = {
        ratios: s.ratios,
        saved: [entry, ...s.saved].slice(0, 50),
      };
      saveState(next);
      return next;
    });
    return entry;
  },

  deleteSimulation: (id) =>
    set((s) => {
      const next: PersistedCalculatorState = {
        ratios: s.ratios,
        saved: s.saved.filter((item) => item.id !== id),
      };
      saveState(next);
      return next;
    }),

  updateRatios: (patch) =>
    set((s) => {
      const next: PersistedCalculatorState = {
        ratios: sanitizeRatios({ ...s.ratios, ...patch }),
        saved: s.saved,
      };
      saveState(next);
      return next;
    }),

  resetRatios: () =>
    set((s) => {
      const next: PersistedCalculatorState = {
        ratios: { ...DEFAULT_CALC_RATIOS },
        saved: s.saved,
      };
      saveState(next);
      return next;
    }),
}));

registerStoreRehydrator(CALCULATOR_STORAGE_KEY, () => {
  useCalculatorStore.setState(loadState());
});
