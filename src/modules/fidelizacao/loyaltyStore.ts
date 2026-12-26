import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { todayLocal, type LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';
import { DEFAULT_LOYALTY_RULES } from './loyaltyEngine';
import type {
  LoyaltyAdjustment,
  LoyaltyCoupon,
  LoyaltyRules,
  NpsSurveyEntry,
} from './types';

export const LOYALTY_STORAGE_KEY = STORAGE_KEYS.fidelizacao;

interface PersistedLoyaltyState {
  rules: LoyaltyRules;
  surveys: NpsSurveyEntry[];
  adjustments: LoyaltyAdjustment[];
  coupons: LoyaltyCoupon[];
}

const DEFAULT_COUPONS: LoyaltyCoupon[] = [
  {
    id: 'cpn-retorno50',
    codigo: 'RETORNO50',
    descricao: 'Desconto de reativação para clientes recorrentes',
    tipo: 'valor_fixo',
    valor: 5000,
    valorMinimoCents: 35000,
    limiteUsos: 0,
    usosRealizados: 0,
    validade: '2027-12-31',
    ativo: true,
  },
];

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadState(): PersistedLoyaltyState {
  const res = safeReadJson(LOYALTY_STORAGE_KEY, (val): val is Partial<PersistedLoyaltyState> =>
    isPlainObject(val)
  );
  if (res.status === 'corrupted') {
    return { rules: { ...DEFAULT_LOYALTY_RULES }, surveys: [], adjustments: [], coupons: [] };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      rules: isPlainObject(parsed.rules)
        ? { ...DEFAULT_LOYALTY_RULES, ...parsed.rules }
        : { ...DEFAULT_LOYALTY_RULES },
      surveys: Array.isArray(parsed.surveys) ? parsed.surveys : [],
      adjustments: Array.isArray(parsed.adjustments) ? parsed.adjustments : [],
      coupons: Array.isArray(parsed.coupons) ? parsed.coupons : [...DEFAULT_COUPONS],
    };
  }
  return { rules: { ...DEFAULT_LOYALTY_RULES }, surveys: [], adjustments: [], coupons: [...DEFAULT_COUPONS] };
}

function saveState(state: PersistedLoyaltyState): void {
  safeWriteJson(LOYALTY_STORAGE_KEY, state);
}

interface LoyaltyStoreState extends PersistedLoyaltyState {
  updateRules: (patch: Partial<LoyaltyRules>) => void;
  recordSurveySent: (entry: Omit<NpsSurveyEntry, 'id' | 'dataEnvio' | 'comentario'>) => void;
  saveSurveyResponse: (surveyId: string, nota: number, comentario: string, dataResposta?: LocalDate) => void;
  addAdjustment: (input: {
    clienteId: string;
    tipo: LoyaltyAdjustment['tipo'];
    valorCents: Cents;
    motivo: string;
  }) => void;
  addCoupon: (input: Omit<LoyaltyCoupon, 'id' | 'usosRealizados'>) => void;
  toggleCouponActive: (couponId: string) => void;
  incrementCouponUse: (couponId: string) => void;
}

const initial = loadState();

export const useLoyaltyStore = create<LoyaltyStoreState>((set, get) => ({
  ...initial,

  updateRules: (patch) => {
    const next: PersistedLoyaltyState = {
      ...get(),
      rules: {
        cashbackPercent: Math.max(0, Math.min(20, patch.cashbackPercent ?? get().rules.cashbackPercent)),
        minRentalForCashbackCents: Math.max(0, Math.round(patch.minRentalForCashbackCents ?? get().rules.minRentalForCashbackCents)),
        inactiveDaysThreshold: Math.max(15, Math.round(patch.inactiveDaysThreshold ?? get().rules.inactiveDaysThreshold)),
        referralBonusCents: Math.max(0, Math.round(patch.referralBonusCents ?? get().rules.referralBonusCents)),
      },
    };
    saveState(next);
    set(next);
  },

  recordSurveySent: (entry) => {
    if (get().surveys.some((s) => s.rentalId === entry.rentalId)) return;
    const survey: NpsSurveyEntry = {
      ...entry,
      id: `nps-${generateId().slice(0, 8)}`,
      dataEnvio: todayLocal(),
      comentario: '',
    };
    const next: PersistedLoyaltyState = {
      ...get(),
      surveys: [survey, ...get().surveys],
    };
    saveState(next);
    set(next);
  },

  saveSurveyResponse: (surveyId, nota, comentario, dataResposta) => {
    const clampedNota = Math.max(0, Math.min(10, Math.round(nota)));
    const next: PersistedLoyaltyState = {
      ...get(),
      surveys: get().surveys.map((s) =>
        s.id === surveyId
          ? {
              ...s,
              nota: clampedNota,
              comentario: comentario.trim(),
              dataResposta: dataResposta ?? todayLocal(),
            }
          : s
      ),
    };
    saveState(next);
    set(next);
  },

  addAdjustment: (input) => {
    const adj: LoyaltyAdjustment = {
      id: `adj-${generateId().slice(0, 8)}`,
      clienteId: input.clienteId,
      data: todayLocal(),
      tipo: input.tipo,
      valorCents: Math.max(0, Math.round(input.valorCents || 0)),
      motivo: input.motivo.trim() || 'Ajuste de fidelidade',
    };
    const next: PersistedLoyaltyState = {
      ...get(),
      adjustments: [adj, ...get().adjustments],
    };
    saveState(next);
    set(next);
  },

  addCoupon: (input) => {
    const coupon: LoyaltyCoupon = {
      ...input,
      id: `cpn-${generateId().slice(0, 8)}`,
      codigo: input.codigo.trim().toUpperCase().replace(/\s+/g, ''),
      usosRealizados: 0,
    };
    const next: PersistedLoyaltyState = {
      ...get(),
      coupons: [coupon, ...get().coupons],
    };
    saveState(next);
    set(next);
  },

  toggleCouponActive: (couponId) => {
    const next: PersistedLoyaltyState = {
      ...get(),
      coupons: get().coupons.map((c) => (c.id === couponId ? { ...c, ativo: !c.ativo } : c)),
    };
    saveState(next);
    set(next);
  },

  incrementCouponUse: (couponId) => {
    const next: PersistedLoyaltyState = {
      ...get(),
      coupons: get().coupons.map((c) =>
        c.id === couponId ? { ...c, usosRealizados: c.usosRealizados + 1 } : c
      ),
    };
    saveState(next);
    set(next);
  },
}));

registerStoreRehydrator(LOYALTY_STORAGE_KEY, () => {
  useLoyaltyStore.setState(loadState());
});
