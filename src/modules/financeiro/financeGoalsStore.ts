import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export const FINANCE_GOALS_STORAGE_KEY = STORAGE_KEYS.financeiroMetas;

export interface CollectionLogEntry {
  receivableId: string;
  sentAtIso: LocalDate;
  note: string;
}

interface PersistedFinanceGoalsState {
  monthlyGoalCentsByMonth: Record<string, Cents>;
  defaultMonthlyGoalCents: Cents;
  collectionLogs: Record<string, CollectionLogEntry>;
}

const DEFAULT_STATE: PersistedFinanceGoalsState = {
  monthlyGoalCentsByMonth: {},
  defaultMonthlyGoalCents: 3500000, // R$ 35.000,00 padrão inicial
  collectionLogs: {},
};

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadState(): PersistedFinanceGoalsState {
  const res = safeReadJson(FINANCE_GOALS_STORAGE_KEY, (val): val is Partial<PersistedFinanceGoalsState> =>
    isPlainObject(val)
  );
  if (res.status === 'corrupted') {
    return { monthlyGoalCentsByMonth: {}, defaultMonthlyGoalCents: 0, collectionLogs: {} };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      monthlyGoalCentsByMonth: isPlainObject(parsed.monthlyGoalCentsByMonth)
        ? (parsed.monthlyGoalCentsByMonth as Record<string, Cents>)
        : {},
      defaultMonthlyGoalCents:
        typeof parsed.defaultMonthlyGoalCents === 'number' &&
        Number.isFinite(parsed.defaultMonthlyGoalCents) &&
        parsed.defaultMonthlyGoalCents >= 0
          ? Math.round(parsed.defaultMonthlyGoalCents)
          : DEFAULT_STATE.defaultMonthlyGoalCents,
      collectionLogs: isPlainObject(parsed.collectionLogs)
        ? (parsed.collectionLogs as Record<string, CollectionLogEntry>)
        : {},
    };
  }
  return { ...DEFAULT_STATE };
}

function saveState(state: PersistedFinanceGoalsState): void {
  safeWriteJson(FINANCE_GOALS_STORAGE_KEY, state);
}

interface FinanceGoalsStore extends PersistedFinanceGoalsState {
  setMonthlyGoalCents: (monthPrefix: string, cents: Cents) => void;
  markCollectionSent: (receivableId: string, sentAtIso: LocalDate, note?: string) => void;
  clearCollectionLog: (receivableId: string) => void;
}

const initial = loadState();

export const useFinanceGoalsStore = create<FinanceGoalsStore>((set) => ({
  ...initial,

  setMonthlyGoalCents: (monthPrefix, cents) =>
    set((s) => {
      const safeCents = Math.max(0, Math.round(Number.isFinite(cents) ? cents : 0));
      const next: PersistedFinanceGoalsState = {
        ...s,
        defaultMonthlyGoalCents: safeCents,
        monthlyGoalCentsByMonth: {
          ...s.monthlyGoalCentsByMonth,
          [monthPrefix]: safeCents,
        },
      };
      saveState(next);
      return next;
    }),

  markCollectionSent: (receivableId, sentAtIso, note) =>
    set((s) => {
      const next: PersistedFinanceGoalsState = {
        ...s,
        collectionLogs: {
          ...s.collectionLogs,
          [receivableId]: {
            receivableId,
            sentAtIso,
            note: note?.trim() || 'Cobrança enviada via WhatsApp',
          },
        },
      };
      saveState(next);
      return next;
    }),

  clearCollectionLog: (receivableId) =>
    set((s) => {
      const nextLogs = { ...s.collectionLogs };
      delete nextLogs[receivableId];
      const next: PersistedFinanceGoalsState = {
        ...s,
        collectionLogs: nextLogs,
      };
      saveState(next);
      return next;
    }),
}));

registerStoreRehydrator(FINANCE_GOALS_STORAGE_KEY, () => {
  useFinanceGoalsStore.setState(loadState());
});
