import { create } from 'zustand';
import type { LocalDate } from '../../shared/utils/dates';
import type { Cents } from '../../shared/utils/money';

export const FINANCE_GOALS_STORAGE_KEY = 'zinc_financeiro_metas_v1';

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
  if (!canUseStorage()) return { ...DEFAULT_STATE };
  try {
    const raw = globalThis.localStorage.getItem(FINANCE_GOALS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<PersistedFinanceGoalsState>;
    return {
      monthlyGoalCentsByMonth:
        parsed.monthlyGoalCentsByMonth &&
        typeof parsed.monthlyGoalCentsByMonth === 'object' &&
        !Array.isArray(parsed.monthlyGoalCentsByMonth)
          ? parsed.monthlyGoalCentsByMonth
          : {},
      defaultMonthlyGoalCents:
        typeof parsed.defaultMonthlyGoalCents === 'number' &&
        Number.isFinite(parsed.defaultMonthlyGoalCents) &&
        parsed.defaultMonthlyGoalCents >= 0
          ? Math.round(parsed.defaultMonthlyGoalCents)
          : DEFAULT_STATE.defaultMonthlyGoalCents,
      collectionLogs:
        parsed.collectionLogs &&
        typeof parsed.collectionLogs === 'object' &&
        !Array.isArray(parsed.collectionLogs)
          ? parsed.collectionLogs
          : {},
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveState(state: PersistedFinanceGoalsState): void {
  if (!canUseStorage()) return;
  try {
    globalThis.localStorage.setItem(FINANCE_GOALS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Armazenamento cheio ou indisponível
  }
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
