import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  canUseAnyPersistentStorage,
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import type { Cents } from '../../shared/utils/money';

export const ASSISTANT_STORAGE_KEY = STORAGE_KEYS.assistente;

interface PersistedAssistantState {
  horizonWeeks: 8 | 10 | 12;
  weeklyTargetCents: Cents;
  dismissedActionIds: string[];
}

function isValidPersistedAssistant(val: unknown): val is PersistedAssistantState {
  return (
    isPlainObject(val) &&
    (val.horizonWeeks === 8 || val.horizonWeeks === 10 || val.horizonWeeks === 12) &&
    typeof val.weeklyTargetCents === 'number'
  );
}

function loadState(): PersistedAssistantState {
  const res = safeReadJson(ASSISTANT_STORAGE_KEY, isValidPersistedAssistant);
  if (res.status === 'ok') {
    return {
      horizonWeeks: res.value.horizonWeeks,
      weeklyTargetCents: res.value.weeklyTargetCents,
      dismissedActionIds: Array.isArray(res.value.dismissedActionIds)
        ? res.value.dismissedActionIds
        : [],
    };
  }
  return {
    horizonWeeks: 12,
    weeklyTargetCents: 600_000, // R$ 6.000,00 meta semanal inicial
    dismissedActionIds: [],
  };
}

function saveState(state: PersistedAssistantState): void {
  if (!canUseAnyPersistentStorage()) return;
  safeWriteJson(ASSISTANT_STORAGE_KEY, state);
}

interface AssistantStoreState extends PersistedAssistantState {
  setHorizonWeeks: (weeks: 8 | 10 | 12) => void;
  setWeeklyTargetCents: (cents: Cents) => void;
  dismissAction: (id: string) => void;
  resetDismissedActions: () => void;
}

export const useAssistantStore = create<AssistantStoreState>((set, get) => {
  const initial = loadState();
  const persist = (next: PersistedAssistantState) => {
    saveState(next);
    set(next);
  };

  return {
    ...initial,

    setHorizonWeeks: (horizonWeeks) => {
      persist({
        horizonWeeks,
        weeklyTargetCents: get().weeklyTargetCents,
        dismissedActionIds: get().dismissedActionIds,
      });
    },

    setWeeklyTargetCents: (weeklyTargetCents) => {
      persist({
        horizonWeeks: get().horizonWeeks,
        weeklyTargetCents: Math.max(0, Math.round(weeklyTargetCents)),
        dismissedActionIds: get().dismissedActionIds,
      });
    },

    dismissAction: (id) => {
      const nextIds = Array.from(new Set([...get().dismissedActionIds, id]));
      persist({
        horizonWeeks: get().horizonWeeks,
        weeklyTargetCents: get().weeklyTargetCents,
        dismissedActionIds: nextIds,
      });
    },

    resetDismissedActions: () => {
      persist({
        horizonWeeks: get().horizonWeeks,
        weeklyTargetCents: get().weeklyTargetCents,
        dismissedActionIds: [],
      });
    },
  };
});

registerStoreRehydrator(ASSISTANT_STORAGE_KEY, () => {
  useAssistantStore.setState(loadState());
});
